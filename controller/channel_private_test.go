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

func TestElevenLabsAndOpenCodeCoexistence(t *testing.T) {
	// Default base URL and adaptor resolution for private ElevenLabs (1001) and upstream OpenCode (64).
	assert.Equal(t, "https://api.elevenlabs.io", constant.GetChannelBaseURL(constant.ChannelTypeElevenLabs))
	apiType, ok := common.ChannelType2APIType(constant.ChannelTypeElevenLabs)
	require.True(t, ok)
	assert.Equal(t, constant.APITypeElevenLabs, apiType)
	adaptor := relay.GetAdaptor(apiType)
	require.NotNil(t, adaptor)
	assert.Equal(t, "ElevenLabs", adaptor.GetChannelName())

	assert.Equal(t, "https://opencode.ai/inference/openai", constant.GetChannelBaseURL(constant.ChannelTypeOpenCode))
	openCodeAPIType, ok := common.ChannelType2APIType(constant.ChannelTypeOpenCode)
	require.True(t, ok)
	assert.NotEqual(t, constant.APITypeElevenLabs, openCodeAPIType)

	db := setupModelListControllerTestDB(t)
	require.NoError(t, db.AutoMigrate(&model.Channel{}, &model.Ability{}))

	// Create ElevenLabs channel (1001) and OpenCode channel (64) without remapping 64 -> 1001.
	createELBody := `{"mode":"single","channel":{"name":"el-create","type":1001,"key":"xi-key-1","models":"eleven_v4","group":"default"}}`
	rec := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(rec)
	c.Request = httptest.NewRequest(http.MethodPost, "/api/channel/", bytes.NewBufferString(createELBody))
	c.Request.Header.Set("Content-Type", "application/json")
	c.Set("id", 1)
	c.Set("role", common.RoleRootUser)
	AddChannel(c)
	require.Equal(t, http.StatusOK, rec.Code)

	var createdEL model.Channel
	require.NoError(t, db.Where("name = ?", "el-create").First(&createdEL).Error)
	assert.Equal(t, constant.ChannelTypeElevenLabs, createdEL.Type)

	createOCBody := `{"mode":"single","channel":{"name":"oc-create","type":64,"key":"oc-key-1","models":"deepseek-v4.1-flash","group":"default"}}`
	recOC := httptest.NewRecorder()
	cOC, _ := gin.CreateTestContext(recOC)
	cOC.Request = httptest.NewRequest(http.MethodPost, "/api/channel/", bytes.NewBufferString(createOCBody))
	cOC.Request.Header.Set("Content-Type", "application/json")
	cOC.Set("id", 1)
	cOC.Set("role", common.RoleRootUser)
	AddChannel(cOC)
	require.Equal(t, http.StatusOK, recOC.Code)

	var createdOC model.Channel
	require.NoError(t, db.Where("name = ?", "oc-create").First(&createdOC).Error)
	assert.Equal(t, constant.ChannelTypeOpenCode, createdOC.Type)

	// SearchChannels filters 1001 and 64 strictly without cross-matching.
	for _, tc := range []struct {
		queryType  int
		expectedID int
	}{
		{queryType: constant.ChannelTypeElevenLabs, expectedID: createdEL.Id},
		{queryType: constant.ChannelTypeOpenCode, expectedID: createdOC.Id},
	} {
		recSearch := httptest.NewRecorder()
		cSearch, _ := gin.CreateTestContext(recSearch)
		cSearch.Request = httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/channel/search?type=%d", tc.queryType), nil)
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
		assert.Equal(t, tc.expectedID, searchResp.Data.Items[0].Id)
		assert.Equal(t, tc.queryType, searchResp.Data.Items[0].Type)
	}
}
