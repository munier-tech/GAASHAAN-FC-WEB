package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestValidateNewswireDraftRequest(t *testing.T) {
	tests := []struct {
		name    string
		url     string
		text    string
		lang    string
		wantErr bool
	}{
		{name: "facebook post", url: "https://www.facebook.com/gaashaan/posts/123", text: "Matchday update for Gaashaan FC", lang: "English"},
		{name: "fb watch", url: "https://fb.watch/abc123/", text: "Warbixin cusub oo kooxda Gaashaan ah", lang: "Somali"},
		{name: "reject other site", url: "https://example.com/post", text: "Gaashaan FC news", lang: "English", wantErr: true},
		{name: "reject insecure Facebook URL", url: "http://facebook.com/post", text: "Gaashaan FC news", lang: "English", wantErr: true},
		{name: "reject missing text", url: "https://facebook.com/post", lang: "English", wantErr: true},
		{name: "reject unsupported language", url: "https://facebook.com/post", text: "Gaashaan FC news", lang: "Arabic", wantErr: true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			err := validateNewswireDraftRequest(newswireDraftRequest{
				SourceURL: test.url, SourceText: test.text, Language: test.lang,
			})
			if (err != nil) != test.wantErr {
				t.Fatalf("validateNewswireDraftRequest() error = %v, wantErr %v", err, test.wantErr)
			}
		})
	}
}

func TestGenerateNewsDraftRequiresAPIKey(t *testing.T) {
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	context, _ := gin.CreateTestContext(recorder)
	context.Request = httptest.NewRequest(http.MethodPost, "/admin/news/ai-draft", strings.NewReader(`{}`))

	generateNewsDraft("", "")(context)

	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want %d", recorder.Code, http.StatusServiceUnavailable)
	}
	if !strings.Contains(recorder.Body.String(), "OPENAI_API_KEY") {
		t.Fatalf("response should explain that AI configuration is missing")
	}
}
