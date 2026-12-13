"use strict";
(() => {
  // packages/extension/src/bridgeProtocol.ts
  var REQ = "DR_DEBUG_BRIDGE_REQ";
  var RES = "DR_DEBUG_BRIDGE_RES";
  var PUSH = "DR_DEBUG_BRIDGE_PUSH";

  // packages/extension/src/bridge.ts
  function respond(id, ok, result, error) {
    window.postMessage({ source: RES, id, ok, result, error }, "*");
  }
  function push(event, payload) {
    window.postMessage({ source: PUSH, event, payload }, "*");
  }
  function askWorker(type, payload) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        const err = chrome.runtime.lastError;
        if (err) return reject(new Error(err.message));
        resolve(response);
      });
    });
  }
  window.addEventListener("message", async (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.source !== REQ || !msg.id) return;
    try {
      switch (msg.op) {
        case "GET_SETTINGS": {
          const settings = await askWorker("DR_DEBUG_GET_SETTINGS");
          const { apiKey, ...safe } = settings || {};
          respond(msg.id, true, {
            ...safe,
            hasApiKey: Boolean(apiKey),
            apiKeyMasked: apiKey ? "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" + apiKey.slice(-4) : void 0
          });
          break;
        }
        case "SAVE_SETTINGS": {
          const res = await askWorker("DR_DEBUG_SAVE_SETTINGS", msg.payload);
          respond(msg.id, true, res);
          break;
        }
        case "LLM_CHAT": {
          const res = await askWorker("DR_DEBUG_LLM_CHAT", msg.payload);
          if (res?.error) respond(msg.id, false, void 0, res.error);
          else respond(msg.id, true, res?.result);
          break;
        }
        case "TEST_CONNECTION": {
          const res = await askWorker("DR_DEBUG_TEST_CONNECTION", msg.payload);
          respond(msg.id, true, res?.result || { success: false, message: "No response from background worker" });
          break;
        }
        case "GET_DOCKER_STATE": {
          const res = await askWorker("DR_DEBUG_GET_DOCKER_STATE");
          respond(msg.id, true, res);
          break;
        }
        case "DOCKER_FETCH": {
          const res = await askWorker("DR_DEBUG_DOCKER_FETCH", msg.payload);
          if (res?.error) respond(msg.id, false, void 0, res.error);
          else respond(msg.id, true, res?.result);
          break;
        }
        case "MCP_FETCH": {
          const res = await askWorker("DR_DEBUG_MCP_FETCH", msg.payload);
          if (res?.ok === false) respond(msg.id, false, void 0, res.error);
          else respond(msg.id, true, res?.result ?? null);
          break;
        }
        case "EXECUTE_MCP_COMMAND": {
          const res = await askWorker("DR_DEBUG_EXECUTE_MCP_COMMAND", msg.payload);
          if (res?.ok === false) respond(msg.id, false, void 0, res.error);
          else respond(msg.id, true, res?.result ?? res);
          break;
        }
        default:
          respond(msg.id, false, void 0, `Unknown bridge op: ${msg.op}`);
      }
    } catch (err) {
      respond(msg.id, false, void 0, err?.message || "Bridge failure");
    }
  });
  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      switch (message?.type) {
        case "DR_DEBUG_TOGGLE_UI":
          push("TOGGLE_UI");
          sendResponse({ status: "forwarded" });
          break;
        case "DR_DEBUG_TRIGGER_INVESTIGATION":
          push("INVESTIGATE", { goal: message.goal });
          sendResponse({ status: "forwarded" });
          break;
        case "DR_DEBUG_UPDATE_SETTINGS":
          push("SETTINGS_CHANGED", message.settings);
          sendResponse({ status: "forwarded" });
          break;
        case "DR_DEBUG_DOCKER_EVENT":
          push("DOCKER_EVENT", message.data);
          sendResponse({ status: "forwarded" });
          break;
        case "DR_DEBUG_RECENTER_PILL":
          push("RECENTER_PILL");
          sendResponse({ status: "forwarded" });
          break;
        default:
          return false;
      }
      return false;
    });
  }
  if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      const changed = Object.keys(changes);
      if (changed.some((k) => ["apiKey", "baseURL", "model", "provider", "enableUI"].includes(k))) {
        push("SETTINGS_CHANGED");
      }
    });
  }
})();
