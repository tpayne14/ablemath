import { describe, expect, it, vi } from "vitest";
import { appPage } from "./pages";

describe("which navigations the service worker answers", () => {
  it("gives every screen of the app its page", () => {
    for (const path of ["/", "/class", "/class/boards", "/class/board/abc-_123", "/class/a/work/b"]) {
      expect(appPage(path), path).toBe("index.html");
    }
  });

  it("gives the joining pages the copy with their own headers", () => {
    for (const path of ["/join", "/join/", "/join/work/abc123"]) expect(appPage(path), path).toBe("join");
  });

  it("never answers for the server, a built file, or anything naming a file", () => {
    for (const path of ["/api", "/api/me", "/api/auth/start", "/assets/x-1.js", "/sw.js", "/favicon.svg", "/x.json"]) {
      expect(appPage(path), path).toBeNull();
    }
  });
});

describe("in a build without classes (the public site)", () => {
  it("has no class pages to answer with, and still has the board", async () => {
    vi.stubEnv("VITE_CLASSES", "");
    vi.resetModules();
    const { appPage: without } = await import("./pages");
    for (const path of ["/class", "/class/about-for-schools", "/join", "/join/work/abc123", "/plans"]) {
      expect(without(path), path).toBeNull();
    }
    expect(without("/")).toBe("index.html");
    vi.unstubAllEnvs();
  });
});
