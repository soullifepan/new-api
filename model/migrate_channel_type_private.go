package model

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/setting/request_plugin_setting"
	"gorm.io/gorm"
)

const (
	// ChannelTypeElevenLabs1001MigrationFlagKey is the persistent one-shot flag in
	// the options table recording that legacy ElevenLabs ID 64 has been migrated to
	// private ID 1001. Once set to "true", the migration never touches type 64
	// again so Release B can safely reclaim ID 64 for upstream channels (e.g. OpenCode).
	ChannelTypeElevenLabs1001MigrationFlagKey = "migration.channel_type_elevenlabs_1001_done"

	// legacyChannelTypeElevenLabs is kept package-private strictly for this one-shot
	// historical database migration; runtime code treats 64 as upstream ChannelTypeOpenCode.
	legacyChannelTypeElevenLabs = 64
)

var knownChannelTypesOptionKeys = map[string]struct{}{
	"global.chat_completions_to_responses_policy": {},
	request_plugin_setting.InstancesOption:        {},
}

// MigrateChannelTypeElevenLabs1001 performs a one-shot transactional migration
// of ElevenLabs from legacy channel type 64 to private channel type 1001 across
// channels, tasks, and JSON options containing channel_types. Historical logs
// are intentionally left untouched.
func MigrateChannelTypeElevenLabs1001(db *gorm.DB) error {
	if db == nil {
		return errors.New("database is not initialized")
	}

	migrated := false
	err := db.Transaction(func(tx *gorm.DB) error {
		var flag Option
		err := tx.Where(&Option{Key: ChannelTypeElevenLabs1001MigrationFlagKey}).First(&flag).Error
		if err == nil && strings.EqualFold(strings.TrimSpace(flag.Value), "true") {
			return nil
		}
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return fmt.Errorf("read migration flag %s: %w", ChannelTypeElevenLabs1001MigrationFlagKey, err)
		}

		if tx.Migrator().HasTable(&Channel{}) {
			if err := tx.Model(&Channel{}).
				Where("type = ?", legacyChannelTypeElevenLabs).
				Update("type", constant.ChannelTypeElevenLabs).Error; err != nil {
				return fmt.Errorf("migrate channels type 64 -> 1001: %w", err)
			}
		}

		if tx.Migrator().HasTable(&Task{}) {
			if err := tx.Model(&Task{}).
				Where("platform = ?", strconv.Itoa(legacyChannelTypeElevenLabs)).
				Update("platform", strconv.Itoa(constant.ChannelTypeElevenLabs)).Error; err != nil {
				return fmt.Errorf("migrate tasks platform 64 -> 1001: %w", err)
			}
		}

		if tx.Migrator().HasTable(&Option{}) {
			var options []Option
			if err := tx.Where("value LIKE ?", `%"channel_types"%`).Find(&options).Error; err != nil {
				return fmt.Errorf("query options with channel_types: %w", err)
			}
			for _, opt := range options {
				updated, changed, err := migrateChannelTypesJSON(
					[]byte(opt.Value),
					legacyChannelTypeElevenLabs,
					constant.ChannelTypeElevenLabs,
				)
				if err != nil {
					if _, isKnown := knownChannelTypesOptionKeys[opt.Key]; isKnown {
						return fmt.Errorf("migrate option %s channel_types: %w", opt.Key, err)
					}
					continue
				}
				if !changed {
					continue
				}
				if err := tx.Model(&Option{}).
					Where(&Option{Key: opt.Key}).
					Update("value", string(updated)).Error; err != nil {
					return fmt.Errorf("update option %s: %w", opt.Key, err)
				}
			}
		}

		flag = Option{
			Key:   ChannelTypeElevenLabs1001MigrationFlagKey,
			Value: "true",
		}
		if err := tx.Save(&flag).Error; err != nil {
			return fmt.Errorf("persist migration flag %s: %w", ChannelTypeElevenLabs1001MigrationFlagKey, err)
		}
		migrated = true
		return nil
	})
	if err != nil {
		return err
	}

	if migrated {
		BumpSyncTopic(SyncTopicChannels)
		BumpSyncTopic(SyncTopicOptions)
		if db == DB {
			common.OptionMapRWMutex.RLock()
			optionMapReady := common.OptionMap != nil
			common.OptionMapRWMutex.RUnlock()
			if optionMapReady {
				if loadErr := LoadOptionsFromDatabase(); loadErr != nil {
					common.SysError(common.LogText("failed to reload options after ElevenLabs channel type migration: %s", loadErr.Error()))
				}
			}
		}
		common.SysLog(common.LogText("migrated ElevenLabs channel type from %d to %d", legacyChannelTypeElevenLabs, constant.ChannelTypeElevenLabs))
	}
	return nil
}

// migrateChannelTypesJSON structurally replaces `from` with `to` (deduplicating
// while preserving order) inside every "channel_types" integer array in a JSON
// document without touching any other fields or using raw string replacement.
func migrateChannelTypesJSON(raw []byte, from, to int) ([]byte, bool, error) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 {
		return raw, false, nil
	}

	switch trimmed[0] {
	case '{':
		var obj map[string]json.RawMessage
		if err := common.Unmarshal(trimmed, &obj); err != nil {
			return raw, false, err
		}
		changed := false
		for key, val := range obj {
			if key == "channel_types" {
				var channelTypes []int
				if err := common.Unmarshal(val, &channelTypes); err == nil {
					migratedTypes, listChanged := replaceChannelTypeList(channelTypes, from, to)
					if listChanged {
						encoded, err := common.Marshal(migratedTypes)
						if err != nil {
							return raw, false, err
						}
						obj[key] = encoded
						changed = true
					}
				}
				continue
			}
			updatedVal, childChanged, err := migrateChannelTypesJSON(val, from, to)
			if err != nil {
				return raw, false, err
			}
			if childChanged {
				obj[key] = updatedVal
				changed = true
			}
		}
		if !changed {
			return raw, false, nil
		}
		encoded, err := common.Marshal(obj)
		if err != nil {
			return raw, false, err
		}
		return encoded, true, nil

	case '[':
		var arr []json.RawMessage
		if err := common.Unmarshal(trimmed, &arr); err != nil {
			return raw, false, err
		}
		changed := false
		for i, elem := range arr {
			updatedElem, elemChanged, err := migrateChannelTypesJSON(elem, from, to)
			if err != nil {
				return raw, false, err
			}
			if elemChanged {
				arr[i] = updatedElem
				changed = true
			}
		}
		if !changed {
			return raw, false, nil
		}
		encoded, err := common.Marshal(arr)
		if err != nil {
			return raw, false, err
		}
		return encoded, true, nil

	default:
		return raw, false, nil
	}
}

func replaceChannelTypeList(types []int, from, to int) ([]int, bool) {
	if !slices.Contains(types, from) {
		return types, false
	}
	result := make([]int, 0, len(types))
	for _, t := range types {
		if t == from {
			t = to
		}
		if !slices.Contains(result, t) {
			result = append(result, t)
		}
	}
	return result, true
}
