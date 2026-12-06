package api

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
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

// BLOB_API_VERSION mirrors @vercel/blob (packages/blob/src/api.ts). The server
// uses this to select its request/response behaviour. Older versions applied
// stricter pathname rules; keep this in lockstep with the official SDK.
const blobAPIVersion = "13"

func blobToken() string { return strings.TrimSpace(os.Getenv("BLOB_READ_WRITE_TOKEN")) }

func blobEnabled() bool { return blobToken() != "" }

// blobStoreID extracts the store id embedded in a read/write token so it can be
// sent as the x-vercel-blob-store-id header, matching the official SDK. The
// token format is "<a>_<b>_<c>_<storeId>"; an empty result means "unknown".
func blobStoreID() string {
	parts := strings.Split(blobToken(), "_")
	if len(parts) < 4 {
		return ""
	}
	return parts[3]
}

var blobClient = &http.Client{Timeout: 30 * time.Second}

type blobResult struct {
	URL      string `json:"url"`
	Download string `json:"downloadUrl"`
	Pathname string `json:"pathname"`
}

// blobPut uploads bytes to Vercel Blob and returns the public URL.
//
// The official SDK does NOT place the object name in the URL path. It issues
// `PUT <endpoint>/?pathname=<url-encoded-name>` and reads the name from the
// query string. Putting the name in the path is what produced the
// `bad_request / Invalid pathname` response.
func blobPut(ctx context.Context, data []byte, contentType, name string) (string, error) {
	encodedPathname := url.QueryEscape(name)
	reqURL := blobEndpoint + "/?pathname=" + encodedPathname

	log.Printf("blobPut: method=PUT endpoint=%s apiVersion=%s pathname=%q bytes=%d",
		blobEndpoint+"/", blobAPIVersion, encodedPathname, len(data))

	req, err := http.NewRequestWithContext(ctx, http.MethodPut, reqURL, bytes.NewReader(data))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+blobToken())
	req.Header.Set("x-api-version", blobAPIVersion)
	req.Header.Set("x-content-length", strconv.Itoa(len(data)))
	req.Header.Set("Content-Type", contentType)
	if storeID := blobStoreID(); storeID != "" {
		req.Header.Set("x-vercel-blob-store-id", storeID)
	}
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

// blobDelete removes an object by its URL (best-effort). The official SDK sends
// `POST <endpoint>/delete` with a JSON body of {"urls":[...]}.
func blobDelete(ctx context.Context, objectURL string) error {
	u, err := url.Parse(objectURL)
	if err != nil {
		return err
	}
	if strings.TrimSpace(u.Path) == "" || u.Path == "/" {
		return nil
	}

	payload, err := json.Marshal(map[string][]string{"urls": {objectURL}})
	if err != nil {
		return err
	}

	log.Printf("blobDelete: method=POST endpoint=%s apiVersion=%s", blobEndpoint+"/delete", blobAPIVersion)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, blobEndpoint+"/delete", bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+blobToken())
	req.Header.Set("x-api-version", blobAPIVersion)
	req.Header.Set("Content-Type", "application/json")
	if storeID := blobStoreID(); storeID != "" {
		req.Header.Set("x-vercel-blob-store-id", storeID)
	}
	resp, err := blobClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	io.Copy(io.Discard, io.LimitReader(resp.Body, 1<<20))
	return nil
}