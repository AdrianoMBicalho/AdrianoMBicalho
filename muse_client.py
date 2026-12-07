# language: Python 3.9+, file: muse_client.py, target: muse.ai REST API
# Full client for muse.ai: auth, upload (file + URL), list, metadata, delete,
# semantic/AI search, and embed/player URL helpers. Plus a small CLI.
#
# Endpoints and the "Key" auth header below reflect the documented muse.ai API.
# If your current docs show a different path, it's a one-line change in the
# METHOD/PATH of the matching method — the structure stays identical.
#
# Requires: pip install requests
# Auth: get your API key at muse.ai -> account settings -> API.
#   export MUSE_API_KEY="your_key_here"
#
# NOTE: muse.ai is blocked by THIS cloud session's network policy, so running
# this here fails at DNS (getaddrinfo ENOTFOUND). Run it on your own machine,
# where the host resolves normally.

from __future__ import annotations

import os
import sys
import json
import time
import argparse
from typing import Any, Optional, Iterator

import requests


class MuseError(RuntimeError):
    """Raised when the muse.ai API returns a non-2xx response."""

    def __init__(self, status: int, body: str):
        self.status = status
        self.body = body
        super().__init__(f"muse.ai API error {status}: {body}")


class MuseClient:
    """Thin, complete client over the muse.ai REST API.

    Auth is a single header: ``Key: <api_key>``. Every call goes through
    ``_request`` so retries, auth, and error handling live in one place.
    """

    BASE_URL = "https://muse.ai/api"

    def __init__(
        self,
        api_key: Optional[str] = None,
        base_url: Optional[str] = None,
        timeout: int = 60,
        max_retries: int = 3,
    ):
        self.api_key = api_key or os.environ.get("MUSE_API_KEY")
        if not self.api_key:
            raise ValueError("No API key. Pass api_key= or set MUSE_API_KEY.")
        self.base_url = (base_url or self.BASE_URL).rstrip("/")
        self.timeout = timeout
        self.max_retries = max_retries
        self.session = requests.Session()
        # muse.ai reads the key from a literal "Key" header, not Bearer.
        self.session.headers.update({"Key": self.api_key})

    # ---- core transport -------------------------------------------------

    def _request(
        self,
        method: str,
        path: str,
        *,
        params: Optional[dict] = None,
        json_body: Optional[dict] = None,
        files: Optional[dict] = None,
        data: Optional[dict] = None,
        stream: bool = False,
    ) -> requests.Response:
        url = f"{self.base_url}/{path.lstrip('/')}"
        backoff = 1.0
        last_exc: Optional[Exception] = None

        for attempt in range(1, self.max_retries + 1):
            try:
                resp = self.session.request(
                    method,
                    url,
                    params=params,
                    json=json_body,
                    files=files,
                    data=data,
                    timeout=self.timeout,
                    stream=stream,
                )
            except requests.RequestException as exc:
                last_exc = exc
                if attempt == self.max_retries:
                    raise
                time.sleep(backoff)
                backoff *= 2
                continue

            # Retry on rate-limit and transient server errors.
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < self.max_retries:
                retry_after = resp.headers.get("Retry-After")
                time.sleep(float(retry_after) if retry_after else backoff)
                backoff *= 2
                continue

            if not resp.ok:
                raise MuseError(resp.status_code, resp.text)
            return resp

        # Only reached if every attempt raised a RequestException.
        raise last_exc if last_exc else RuntimeError("request failed")

    @staticmethod
    def _json(resp: requests.Response) -> Any:
        if not resp.content:
            return None
        try:
            return resp.json()
        except ValueError:
            return resp.text

    # ---- uploads --------------------------------------------------------

    def upload_file(
        self,
        file_path: str,
        *,
        title: Optional[str] = None,
        visibility: Optional[str] = None,
        extra: Optional[dict] = None,
    ) -> dict:
        """Upload a local video file (multipart). Returns the file record,
        including its svid (the muse.ai video id).

        visibility: typically one of "public", "private", "hidden".
        """
        form: dict[str, Any] = {}
        if title:
            form["title"] = title
        if visibility:
            form["visibility"] = visibility
        if extra:
            form.update(extra)

        with open(file_path, "rb") as fh:
            files = {"file": (os.path.basename(file_path), fh)}
            resp = self._request(
                "POST", "/files/upload", files=files, data=form or None
            )
        return self._json(resp)

    def upload_url(
        self,
        url: str,
        *,
        title: Optional[str] = None,
        visibility: Optional[str] = None,
        extra: Optional[dict] = None,
    ) -> dict:
        """Ingest a video from a remote URL. Returns the file record.
        muse.ai fetches the URL server-side; the video then ingests async
        (poll get_file() until ``ingesting`` clears / duration appears).
        """
        body: dict[str, Any] = {"url": url}
        if title:
            body["title"] = title
        if visibility:
            body["visibility"] = visibility
        if extra:
            body.update(extra)
        resp = self._request("POST", "/files/upload-url", json_body=body)
        return self._json(resp)

    # ---- read -----------------------------------------------------------

    def list_files(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> Any:
        """List files on the account."""
        params: dict[str, Any] = {}
        if limit is not None:
            params["limit"] = limit
        if offset is not None:
            params["offset"] = offset
        resp = self._request("GET", "/files/", params=params or None)
        return self._json(resp)

    def iter_files(self, page_size: int = 100) -> Iterator[dict]:
        """Yield every file, paging transparently."""
        offset = 0
        while True:
            batch = self.list_files(limit=page_size, offset=offset)
            items = batch if isinstance(batch, list) else batch.get("files", [])
            if not items:
                return
            for it in items:
                yield it
            if len(items) < page_size:
                return
            offset += page_size

    def get_file(self, svid: str) -> dict:
        """Fetch one file's metadata by svid."""
        resp = self._request("GET", f"/files/{svid}")
        return self._json(resp)

    def search(self, query: str, *, svid: Optional[str] = None, limit: int = 20) -> Any:
        """AI/semantic search across videos (spoken words + on-screen text).
        Pass svid to scope the search to a single video; omit for account-wide.
        Results carry timestamps you can deep-link into the player (#t=SECONDS).
        """
        params: dict[str, Any] = {"q": query, "limit": limit}
        if svid:
            params["svid"] = svid
        resp = self._request("GET", "/search", params=params)
        return self._json(resp)

    # ---- write/delete ---------------------------------------------------

    def update_file(self, svid: str, **fields: Any) -> dict:
        """Patch a file's mutable fields (title, visibility, ...)."""
        resp = self._request("POST", f"/files/{svid}", json_body=fields)
        return self._json(resp)

    def delete_file(self, svid: str) -> None:
        """Permanently delete a video. Irreversible on muse.ai's side."""
        self._request("DELETE", f"/files/{svid}")

    # ---- url helpers (no network) --------------------------------------

    @staticmethod
    def player_url(svid: str, *, start: Optional[float] = None) -> str:
        """Public watch page. start= jumps to a timestamp in seconds."""
        base = f"https://muse.ai/v/{svid}"
        return f"{base}#t={start}" if start is not None else base

    @staticmethod
    def embed_url(svid: str) -> str:
        """iframe src for embedding the player."""
        return f"https://muse.ai/embed/{svid}"

    @staticmethod
    def embed_iframe(svid: str, *, width: int = 640, height: int = 360) -> str:
        src = MuseClient.embed_url(svid)
        return (
            f'<iframe src="{src}" width="{width}" height="{height}" '
            f'frameborder="0" allowfullscreen '
            f'allow="autoplay; fullscreen; picture-in-picture"></iframe>'
        )


# ---- CLI ---------------------------------------------------------------

def _print(obj: Any) -> None:
    print(json.dumps(obj, indent=2, ensure_ascii=False) if not isinstance(obj, str) else obj)


def main(argv: Optional[list[str]] = None) -> int:
    p = argparse.ArgumentParser(description="muse.ai API client")
    p.add_argument("--key", help="API key (else uses $MUSE_API_KEY)")
    sub = p.add_subparsers(dest="cmd", required=True)

    up = sub.add_parser("upload", help="upload a local file")
    up.add_argument("file")
    up.add_argument("--title")
    up.add_argument("--visibility", choices=["public", "private", "hidden"])

    uu = sub.add_parser("upload-url", help="ingest from a remote URL")
    uu.add_argument("url")
    uu.add_argument("--title")
    uu.add_argument("--visibility", choices=["public", "private", "hidden"])

    sub.add_parser("list", help="list files")

    g = sub.add_parser("get", help="get one file's metadata")
    g.add_argument("svid")

    s = sub.add_parser("search", help="AI search")
    s.add_argument("query")
    s.add_argument("--svid", help="scope to one video")
    s.add_argument("--limit", type=int, default=20)

    d = sub.add_parser("delete", help="delete a file (irreversible)")
    d.add_argument("svid")
    d.add_argument("--yes", action="store_true", help="skip confirmation")

    e = sub.add_parser("embed", help="print embed iframe for an svid")
    e.add_argument("svid")

    args = p.parse_args(argv)
    client = MuseClient(api_key=args.key)

    if args.cmd == "upload":
        _print(client.upload_file(args.file, title=args.title, visibility=args.visibility))
    elif args.cmd == "upload-url":
        _print(client.upload_url(args.url, title=args.title, visibility=args.visibility))
    elif args.cmd == "list":
        _print(client.list_files())
    elif args.cmd == "get":
        _print(client.get_file(args.svid))
    elif args.cmd == "search":
        _print(client.search(args.query, svid=args.svid, limit=args.limit))
    elif args.cmd == "delete":
        if not args.yes:
            ans = input(f"Delete {args.svid}? This cannot be undone [y/N]: ").strip().lower()
            if ans != "y":
                print("aborted")
                return 1
        client.delete_file(args.svid)
        print(f"deleted {args.svid}")
    elif args.cmd == "embed":
        print(client.embed_iframe(args.svid))
    return 0


if __name__ == "__main__":
    sys.exit(main())
