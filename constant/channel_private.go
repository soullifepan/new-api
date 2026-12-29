package constant

import "slices"

// PrivateChannelTypeMin is the start of the reserved high-number range for
// local/private channel and API types so they never collide with upstream
// sequential allocations (< 1000).
const PrivateChannelTypeMin = 1000

const (
	ChannelTypeElevenLabs = 1001
	APITypeElevenLabs     = 1001
)

type PrivateChannelMeta struct {
	ChannelType int
	APIType     int
	Name        string
	BaseURL     string
}

var privateChannelRegistry = map[int]PrivateChannelMeta{
	ChannelTypeElevenLabs: {
		ChannelType: ChannelTypeElevenLabs,
		APIType:     APITypeElevenLabs,
		Name:        "ElevenLabs",
		BaseURL:     "https://api.elevenlabs.io",
	},
}

// NormalizeChannelType returns the canonical channel type ID.
// Release B removed the legacy 64 -> 1001 alias so upstream ChannelTypeOpenCode = 64
// coexists cleanly with private ChannelTypeElevenLabs = 1001.
func NormalizeChannelType(channelType int) int {
	return channelType
}

// IsPrivateChannelType reports whether channelType is in the reserved private
// range (>= PrivateChannelTypeMin).
func IsPrivateChannelType(channelType int) bool {
	return channelType >= PrivateChannelTypeMin
}

// PrivateChannelTypes returns all registered private channel types in sorted order.
func PrivateChannelTypes() []int {
	types := make([]int, 0, len(privateChannelRegistry))
	for channelType := range privateChannelRegistry {
		types = append(types, channelType)
	}
	slices.Sort(types)
	return types
}

// PrivateAPITypes returns all registered private API types in sorted order.
func PrivateAPITypes() []int {
	types := make([]int, 0, len(privateChannelRegistry))
	for _, meta := range privateChannelRegistry {
		if !slices.Contains(types, meta.APIType) {
			types = append(types, meta.APIType)
		}
	}
	slices.Sort(types)
	return types
}

// PrivateChannelBaseURL looks up the built-in default Base URL for a private
// channel type (accepting legacy Release A aliases).
func PrivateChannelBaseURL(channelType int) (string, bool) {
	meta, ok := privateChannelRegistry[NormalizeChannelType(channelType)]
	if !ok {
		return "", false
	}
	return meta.BaseURL, true
}

// PrivateChannelTypeName looks up the display name for a private channel type
// (accepting legacy Release A aliases).
func PrivateChannelTypeName(channelType int) (string, bool) {
	meta, ok := privateChannelRegistry[NormalizeChannelType(channelType)]
	if !ok {
		return "", false
	}
	return meta.Name, true
}

// PrivateChannelType2APIType maps a private channel type (accepting legacy
// Release A aliases) to its API type.
func PrivateChannelType2APIType(channelType int) (int, bool) {
	meta, ok := privateChannelRegistry[NormalizeChannelType(channelType)]
	if !ok {
		return 0, false
	}
	return meta.APIType, true
}
