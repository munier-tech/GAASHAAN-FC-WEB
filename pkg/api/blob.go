package api

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

// Vercel Blob REST integration (no Go SDK). Uploads are public by default, which
// suits club photographs, crests, sponsor and news images. The read/write token
// stays server-side only and is never exposed to the browser.

const blobEndpoint = "https://blob.vercel-storage.com"

// Current Vercel Blob REST API version (matches @vercel/blob BLOB_API_VERSION).
// Older versions (e.g. 10) apply stricter pathname rules and reject valid
// pathnames with "bad_request / Invalid pathname".
const blobAPIVersion = "12"

func blobToken() string { return strings.TrimSpace(os.Getenv("BLOB_READ_WRITE_TOKEN")) }

func blobEnabled() bool { return blobToken() != "" }

var blobClient = &http.Client{Timeout: 30 * time.Second}

type blobResult struct {
	URL      string `json:"url"`
	Download string `json:"downloadUrl"`
	Pathname string `json:"pathname"`
}

// blobPut uploads bytes to Vercel Blob and returns the public URL.
func blobPut(ctx context.Context, data []byte, contentType, name string) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, blobEndpoint+"/"+name, bytes.NewReader(data))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+blobToken())
	req.Header.Set("x-api-version", blobAPIVersion)
	req.Header.Set("x-content-length", strconv.Itoa(len(data)))
	req.Header.Set("Content-Type", contentType)
	resp, err := blobClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("blob upload failed: status %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	var out blobResult
	if err := json.Unmarshal(body, &out); err != nil || out.URL == "" {
		return "", fmt.Errorf("blob upload returned no url")
	}
	return out.URL, nil
}

// blobDelete removes an object by its URL pathname (best-effort).
func blobDelete(ctx context.Context, objectURL string) error {
	u, err := url.Parse(objectURL)
	if err != nil {
		return err
	}
	name := strings.TrimPrefix(u.Path, "/")
	if name == "" {
		return nil
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, blobEndpoint+"/"+name, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+blobToken())
	req.Header.Set("x-api-version", blobAPIVersion)
	resp, err := blobClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	io.Copy(io.Discard, io.LimitReader(resp.Body, 1<<20))
	return nil
}