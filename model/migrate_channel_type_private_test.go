package model

import (
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/setting/model_setting"
	"github.com/QuantumNous/new-api/setting/request_plugin_setting"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestMigrateChannelTypeElevenLabs1001OneShot(t *testing.T) {
	db, err := gorm.Open(sqlite.Open("file:migrate_elevenlabs_1001?mode=memory&cache=shared"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&Channel{}, &Task{}, &Option{}, &Log{}))

	// Seed pre-migration Release A state: legacy type 64 in channels, tasks, options, and historical logs.
	legacyChannel := Channel{Name: "el-legacy", Type: constant.LegacyChannelTypeElevenLabs, Key: "k-el", Models: "eleven_v4", Group: "default", Status: common.ChannelStatusEnabled}
	openaiChannel := Channel{Name: "openai-keep", Type: constant.ChannelTypeOpenAI, Key: "k-oa", Models: "gpt-4o", Group: "default", Status: common.ChannelStatusEnabled}
	require.NoError(t, db.Create(&legacyChannel).Error)
	require.NoError(t, db.Create(&openaiChannel).Error)

	legacyTask := Task{TaskID: "task-el", Platform: constant.TaskPlatform("64"), Action: "dubbing", Status: TaskStatusSuccess}
	otherTask := Task{TaskID: "task-oa", Platform: constant.TaskPlatform("1"), Action: "video", Status: TaskStatusSuccess}
	require.NoError(t, db.Create(&legacyTask).Error)
	require.NoError(t, db.Create(&otherTask).Error)

	policyOpt := Option{
		Key:   "global.chat_completions_to_responses_policy",
		Value: `{"enabled":true,"all_channels":false,"channel_ids":[10,64],"channel_types":[1,64,1001,64]}`,
	}
	pluginOpt := Option{
		Key:   request_plugin_setting.InstancesOption,
		Value: `[{"id":"rp_1","name":"Scoped","plugin":"p1","enabled":true,"global":false,"groups":[],"models":["m1"],"config":{},"plugin_scope":{"models":["m1"],"channel_types":[64,14]}}]`,
	}
	require.NoError(t, db.Create(&policyOpt).Error)
	require.NoError(t, db.Create(&pluginOpt).Error)

	histLog := Log{ChannelId: legacyChannel.Id, ModelName: "eleven_v4", Content: "historical-log-64"}
	require.NoError(t, db.Create(&histLog).Error)

	// First run: migrates 64 -> 1001 across channels, tasks, and JSON options, then persists one-shot flag.
	require.NoError(t, MigrateChannelTypeElevenLabs1001(db))

	var gotLegacy, gotOpenAI Channel
	require.NoError(t, db.First(&gotLegacy, legacyChannel.Id).Error)
	require.NoError(t, db.First(&gotOpenAI, openaiChannel.Id).Error)
	assert.Equal(t, constant.ChannelTypeElevenLabs, gotLegacy.Type)
	assert.Equal(t, constant.ChannelTypeOpenAI, gotOpenAI.Type)

	var gotTaskEL, gotTaskOA Task
	require.NoError(t, db.Where("task_id = ?", "task-el").First(&gotTaskEL).Error)
	require.NoError(t, db.Where("task_id = ?", "task-oa").First(&gotTaskOA).Error)
	assert.Equal(t, constant.TaskPlatform("1001"), gotTaskEL.Platform)
	assert.Equal(t, constant.TaskPlatform("1"), gotTaskOA.Platform)

	var gotPolicyOpt Option
	require.NoError(t, db.Where(&Option{Key: policyOpt.Key}).First(&gotPolicyOpt).Error)
	var parsedPolicy model_setting.ChatCompletionsToResponsesPolicy
	require.NoError(t, common.UnmarshalJsonStr(gotPolicyOpt.Value, &parsedPolicy))
	assert.Equal(t, []int{10, 64}, parsedPolicy.ChannelIDs, "non-channel_types fields must not be rewritten")
	assert.Equal(t, []int{1, 1001}, parsedPolicy.ChannelTypes, "channel_types must replace 64 -> 1001 and deduplicate")

	var gotPluginOpt Option
	require.NoError(t, db.Where(&Option{Key: pluginOpt.Key}).First(&gotPluginOpt).Error)
	var parsedInstances []request_plugin_setting.Instance
	require.NoError(t, common.UnmarshalJsonStr(gotPluginOpt.Value, &parsedInstances))
	require.Len(t, parsedInstances, 1)
	require.NotNil(t, parsedInstances[0].PluginScope)
	assert.Equal(t, []int{1001, 14}, parsedInstances[0].PluginScope.ChannelTypes)

	var flag Option
	require.NoError(t, db.Where(&Option{Key: ChannelTypeElevenLabs1001MigrationFlagKey}).First(&flag).Error)
	assert.Equal(t, "true", flag.Value)

	var gotLog Log
	require.NoError(t, db.First(&gotLog, histLog.Id).Error)
	assert.Equal(t, "historical-log-64", gotLog.Content, "historical logs must stay untouched")

	// Simulate Release B: upstream reclaims ID 64 (e.g., OpenCode). Re-running migration MUST be a no-op.
	openCodeChannel := Channel{Name: "opencode-release-b", Type: 64, Key: "k-oc", Models: "opencode-1", Group: "default", Status: common.ChannelStatusEnabled}
	require.NoError(t, db.Create(&openCodeChannel).Error)
	openCodeTask := Task{TaskID: "task-oc", Platform: constant.TaskPlatform("64"), Action: "code", Status: TaskStatusQueued}
	require.NoError(t, db.Create(&openCodeTask).Error)
	require.NoError(t, db.Model(&Option{}).Where(&Option{Key: policyOpt.Key}).
		Update("value", `{"enabled":true,"all_channels":false,"channel_types":[64]}`).Error)

	require.NoError(t, MigrateChannelTypeElevenLabs1001(db))

	var gotOpenCode Channel
	require.NoError(t, db.First(&gotOpenCode, openCodeChannel.Id).Error)
	assert.Equal(t, 64, gotOpenCode.Type, "one-shot flag must prevent re-migrating Release B channel type 64")

	var gotOpenCodeTask Task
	require.NoError(t, db.Where("task_id = ?", "task-oc").First(&gotOpenCodeTask).Error)
	assert.Equal(t, constant.TaskPlatform("64"), gotOpenCodeTask.Platform, "one-shot flag must prevent re-migrating Release B task platform 64")

	require.NoError(t, db.Where(&Option{Key: policyOpt.Key}).First(&gotPolicyOpt).Error)
	var afterPolicy model_setting.ChatCompletionsToResponsesPolicy
	require.NoError(t, common.UnmarshalJsonStr(gotPolicyOpt.Value, &afterPolicy))
	assert.Equal(t, []int{64}, afterPolicy.ChannelTypes, "one-shot flag must prevent re-migrating Release B option channel_types 64")
}
