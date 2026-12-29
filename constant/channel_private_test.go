package constant

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPrivateChannelTypeCollisionGuard(t *testing.T) {
	privateTypes := PrivateChannelTypes()
	require.NotEmpty(t, privateTypes)

	privateSet := make(map[int]struct{}, len(privateTypes))
	for _, channelType := range privateTypes {
		assert.GreaterOrEqual(t, channelType, PrivateChannelTypeMin,
			"private channel type %d must be >= %d", channelType, PrivateChannelTypeMin)
		assert.True(t, IsPrivateChannelType(channelType))
		privateSet[channelType] = struct{}{}
	}

	privateAPITypes := PrivateAPITypes()
	require.NotEmpty(t, privateAPITypes)
	for _, apiType := range privateAPITypes {
		assert.GreaterOrEqual(t, apiType, PrivateChannelTypeMin,
			"private API type %d must be >= %d", apiType, PrivateChannelTypeMin)
	}

	assert.Less(t, ChannelTypeDummy, PrivateChannelTypeMin,
		"upstream ChannelTypeDummy (%d) must stay below private range (%d)", ChannelTypeDummy, PrivateChannelTypeMin)
	assert.Less(t, APITypeDummy, PrivateChannelTypeMin,
		"upstream APITypeDummy (%d) must stay below private range (%d)", APITypeDummy, PrivateChannelTypeMin)
	assert.Less(t, len(ChannelBaseURLs), PrivateChannelTypeMin,
		"ChannelBaseURLs slice must not be padded into the private range")

	for upstreamType := range ChannelTypeNames {
		assert.Less(t, upstreamType, PrivateChannelTypeMin,
			"upstream channel type %d must be < %d", upstreamType, PrivateChannelTypeMin)
		_, collides := privateSet[upstreamType]
		assert.False(t, collides, "upstream channel type %d collides with private channel registry", upstreamType)
		assert.Equal(t, upstreamType, NormalizeChannelType(upstreamType),
			"upstream channel type %d must not be remapped by NormalizeChannelType", upstreamType)
	}
}

func TestPrivateChannelElevenLabsAndOpenCodeCoexistence(t *testing.T) {
	assert.Equal(t, 1001, ChannelTypeElevenLabs)
	assert.Equal(t, 1001, APITypeElevenLabs)
	assert.Equal(t, 64, ChannelTypeOpenCode)

	// Release B: 64 is upstream OpenCode, never remapped to ElevenLabs (1001).
	assert.Equal(t, ChannelTypeOpenCode, NormalizeChannelType(ChannelTypeOpenCode))
	assert.Equal(t, ChannelTypeElevenLabs, NormalizeChannelType(ChannelTypeElevenLabs))
	assert.Equal(t, ChannelTypeOpenAI, NormalizeChannelType(ChannelTypeOpenAI))

	// OpenCode (64) and ElevenLabs (1001) resolve independently without collision.
	assert.Equal(t, "OpenCode", GetChannelTypeName(ChannelTypeOpenCode))
	assert.Equal(t, "https://opencode.ai/inference/openai", GetChannelBaseURL(ChannelTypeOpenCode))
	_, isPrivate := PrivateChannelType2APIType(ChannelTypeOpenCode)
	assert.False(t, isPrivate)

	assert.Equal(t, "https://api.elevenlabs.io", GetChannelBaseURL(ChannelTypeElevenLabs))
	assert.Equal(t, "ElevenLabs", GetChannelTypeName(ChannelTypeElevenLabs))
	apiType, ok := PrivateChannelType2APIType(ChannelTypeElevenLabs)
	require.True(t, ok)
	assert.Equal(t, APITypeElevenLabs, apiType)

	// Out-of-range sparse IDs never panic.
	assert.NotPanics(t, func() {
		assert.Empty(t, GetChannelBaseURL(-1))
		assert.Empty(t, GetChannelBaseURL(9999))
		assert.Equal(t, "Unknown", GetChannelTypeName(9999))
	})
}
