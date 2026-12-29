package controller

import (
	"bytes"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relay"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestElevenLabsDefaultBaseURLAndDualReadWriteNormalization(t *testing.T) {
	// Default base URL exposed for private ElevenLabs channel type 1001.
	assert.Equal(t, "https://api.elevenlabs.io", constant.GetChannelBaseURL(constant.ChannelTypeElevenLabs))

	// Dual-read compatibility for legacy 64 and canonical private 1001.
	for _, channelType := range []int{constant.LegacyChannelTypeElevenLabs, constant.ChannelTypeElevenLabs} {
		assert.Equal(t, "https://api.elevenlabs.io", constant.GetChannelBaseURL(channelType))
		apiType, ok := common.ChannelType2APIType(channelType)
		require.True(t, ok)
		assert.Equal(t, constant.APITypeElevenLabs, apiType)
		adaptor := relay.GetAdaptor(apiType)
		require.NotNil(t, adaptor)
		assert.Equal(t, "ElevenLabs", adaptor.GetChannelName())
	}

	// Write paths normalize legacy 64 -> 1001 on both create and update.
	db := setupModelListControllerTestDB(t)
	require.NoError(t, db.AutoMigrate(&model.Channel{}, &model.Ability{}))

	createBody := `{"mode":"single","channel":{"name":"el-create","type":64,"key":"xi-key-1","models":"eleven_v4","group":"default"}}`
	rec := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(rec)
	c.Request = httptest.NewRequest(http.MethodPost, "/api/channel/", bytes.NewBufferString(createBody))
	c.Request.Header.Set("Content-Type", "application/json")
	c.Set("id", 1)
	c.Set("role", common.RoleRootUser)
	AddChannel(c)
	require.Equal(t, http.StatusOK, rec.Code)

	var created model.Channel
	require.NoError(t, db.Where("name = ?", "el-create").First(&created).Error)
	assert.Equal(t, constant.ChannelTypeElevenLabs, created.Type)

	updateBody := fmt.Sprintf(`{"id":%d,"name":"el-updated","type":64,"models":"eleven_v4","group":"default"}`, created.Id)
	recUpdate := httptest.NewRecorder()
	cUpdate, _ := gin.CreateTestContext(recUpdate)
	cUpdate.Request = httptest.NewRequest(http.MethodPut, "/api/channel/", bytes.NewBufferString(updateBody))
	cUpdate.Request.Header.Set("Content-Type", "application/json")
	cUpdate.Set("id", 1)
	cUpdate.Set("role", common.RoleRootUser)
	UpdateChannel(cUpdate)
	require.Equal(t, http.StatusOK, recUpdate.Code)

	var updated model.Channel
	require.NoError(t, db.First(&updated, created.Id).Error)
	assert.Equal(t, constant.ChannelTypeElevenLabs, updated.Type)
	assert.Equal(t, "el-updated", updated.Name)

	// SearchChannels normalizes both query type and stored channel type (64 <-> 1001).
	otherChannel := &model.Channel{
		Name:   "openai-other",
		Type:   constant.ChannelTypeOpenAI,
		Key:    "sk-other",
		Models: "gpt-4o",
		Group:  "default",
		Status: common.ChannelStatusEnabled,
	}
	require.NoError(t, db.Create(otherChannel).Error)

	for _, queryType := range []int{constant.LegacyChannelTypeElevenLabs, constant.ChannelTypeElevenLabs} {
		recSearch := httptest.NewRecorder()
		cSearch, _ := gin.CreateTestContext(recSearch)
		cSearch.Request = httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/channel/search?type=%d", queryType), nil)
		SearchChannels(cSearch)
		require.Equal(t, http.StatusOK, recSearch.Code)

		var searchResp struct {
			Success bool `json:"success"`
			Data    struct {
				Items []model.Channel `json:"items"`
				Total int             `json:"total"`
			} `json:"data"`
		}
		require.NoError(t, common.Unmarshal(recSearch.Body.Bytes(), &searchResp))
		require.True(t, searchResp.Success)
		require.Equal(t, 1, searchResp.Data.Total)
		require.Len(t, searchResp.Data.Items, 1)
		assert.Equal(t, created.Id, searchResp.Data.Items[0].Id)
		assert.Equal(t, constant.ChannelTypeElevenLabs, searchResp.Data.Items[0].Type)
	}
}
