var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// electron/main.ts
var import_electron = require("electron");
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);

// server.ts
var import_config = require("dotenv/config");
var import_express = __toESM(require("express"), 1);
var import_fs = __toESM(require("fs"), 1);
var import_path = __toESM(require("path"), 1);
var import_url = require("url");

// server/providerErrors.ts
function normalizeProviderError(providerName, error) {
  const err = typeof error === "object" && error !== null ? error : {};
  const status = typeof err.status === "number" ? err.status : void 0;
  const code = String(err.code ?? err.error?.code ?? "").toLowerCase();
  const type = String(err.type ?? err.error?.type ?? "").toLowerCase();
  const name = String(err.name ?? "").toLowerCase();
  const rawMessage = String(err.message ?? err.error?.message ?? "").toLowerCase();
  if (code === "empty_response") {
    return {
      status: 502,
      code: "EMPTY_RESPONSE",
      message: `${providerName} returned an empty response. Please retry your inquiry.`
    };
  }
  if (code === "insufficient_quota" || type === "insufficient_quota" || rawMessage.includes("insufficient_quota") || rawMessage.includes("exceeded your current quota") || rawMessage.includes("credit balance") || rawMessage.includes("insufficient credit") || rawMessage.includes("spending limit") || rawMessage.includes("usage limit") || rawMessage.includes("exhausted") && !rawMessage.includes("resource_exhausted") || rawMessage.includes("billing") || status === 402) {
    return {
      status: 402,
      code: "INSUFFICIENT_CREDITS",
      message: `Your ${providerName} account does not have sufficient API credits or active billing. Check your ${providerName} billing balance and try again.`
    };
  }
  if (status === 401 || code === "invalid_api_key" || code === "api_key_invalid" || type === "authentication_error" || name === "authenticationerror" || rawMessage.includes("incorrect api key") || rawMessage.includes("invalid api key") || rawMessage.includes("api key not valid") || rawMessage.includes("api_key_invalid") || rawMessage.includes("invalid x-api-key") || rawMessage.includes("invalid bearer") || rawMessage.includes("bad api key") || rawMessage.includes("unauthenticated")) {
    return {
      status: 401,
      code: "INVALID_KEY",
      message: `This ${providerName} API key was rejected. Verify the key in Settings and ensure it has not expired or been revoked.`
    };
  }
  if (status === 403 || type === "permission_error" || name === "permissiondeniederror" || rawMessage.includes("permission_denied")) {
    return {
      status: 403,
      code: "INVALID_KEY",
      message: `This ${providerName} API key does not have permission for the requested model or endpoint.`
    };
  }
  if (status === 429 || status === 529 || type === "rate_limit_error" || type === "overloaded_error" || name === "ratelimiterror" || code === "rate_limit_exceeded" || code === "resource_exhausted" || rawMessage.includes("resource_exhausted") || rawMessage.includes("quota exceeded")) {
    return {
      status: 429,
      code: "RATE_LIMIT",
      message: `${providerName} rate limit or capacity limit reached. Wait a moment before retrying your inquiry.`
    };
  }
  if (name === "apiconnectionerror" || name === "apiconnectiontimeouterror" || code === "enotfound" || code === "econnrefused" || code === "etimedout" || rawMessage.includes("connection error") || rawMessage.includes("timed out") || rawMessage.includes("network")) {
    return {
      status: 503,
      code: "NETWORK_ERROR",
      message: `Could not reach ${providerName} due to a network error or timeout. Check your connection and retry.`
    };
  }
  if (status && status >= 500) {
    return {
      status: 502,
      code: "SERVER_ERROR",
      message: `${providerName} encountered a temporary server error. Please retry in a few moments.`
    };
  }
  if (status === 400 || status === 404) {
    return {
      status,
      code: "BAD_REQUEST",
      message: `${providerName} could not process this request with the configured model. Check your settings and try again.`
    };
  }
  return {
    status: 500,
    code: "SERVER_ERROR",
    message: `An unexpected error occurred while communicating with ${providerName}. Please retry.`
  };
}

// server/providers/anthropicAdapter.ts
var import_sdk = __toESM(require("@anthropic-ai/sdk"), 1);

// server/types.ts
var SERVER_PROVIDER_IDS = [
  "openai",
  "anthropic",
  "xai",
  "google"
];
function isServerProviderId(value) {
  return value === "openai" || value === "anthropic" || value === "xai" || value === "google";
}

// server/providerStore.ts
var PROVIDER_META = {
  openai: {
    displayName: "GPT",
    vendor: "OpenAI",
    envKeyName: "OPENAI_API_KEY",
    envModelName: "OPENAI_MODEL",
    defaultModel: "gpt-4o-mini",
    availableModels: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"]
  },
  anthropic: {
    displayName: "Claude",
    vendor: "Anthropic",
    envKeyName: "ANTHROPIC_API_KEY",
    envModelName: "ANTHROPIC_MODEL",
    defaultModel: "claude-sonnet-5-5",
    availableModels: ["claude-sonnet-5-5", "claude-opus-5", "claude-haiku-4-5"]
  },
  xai: {
    displayName: "Grok",
    vendor: "xAI",
    envKeyName: "XAI_API_KEY",
    envModelName: "XAI_MODEL",
    defaultModel: "grok-4.7",
    availableModels: [
      "grok-4.7",
      "grok-4.6",
      "grok-4.3",
      "grok-4.1-fast",
      "grok-3-mini-latest"
    ]
  },
  google: {
    displayName: "Gemini",
    vendor: "Google",
    envKeyName: "GEMINI_API_KEY",
    envModelName: "GEMINI_MODEL",
    defaultModel: "gemini-helium",
    availableModels: ["gemini-helium", "gemini-3.5-flash-lite"]
  }
};
var runtimeCredentials = /* @__PURE__ */ new Map();
var runtimeModels = /* @__PURE__ */ new Map();
var credentialPersistence = null;
function registerCredentialPersistence(adapter) {
  credentialPersistence = adapter;
}
function maskApiKey(apiKey) {
  const trimmed = apiKey.trim();
  if (trimmed.length < 8) {
    return "\u2022\u2022\u2022\u2022";
  }
  return `\u2022\u2022\u2022\u2022${trimmed.slice(-4)}`;
}
function getProviderVendorLabel(providerId) {
  return PROVIDER_META[providerId].vendor;
}
function getAvailableProviderModels(providerId) {
  const meta = PROVIDER_META[providerId];
  const models = [...meta.availableModels];
  const envModel = process.env[meta.envModelName]?.trim();
  if (envModel && envModel.length > 0 && !models.includes(envModel)) {
    models.unshift(envModel);
  }
  return models;
}
function getConfiguredProviderModel(providerId) {
  const override = runtimeModels.get(providerId);
  if (override) {
    return override;
  }
  const meta = PROVIDER_META[providerId];
  const envModel = process.env[meta.envModelName]?.trim();
  return envModel && envModel.length > 0 ? envModel : meta.defaultModel;
}
function setRuntimeProviderModel(providerId, model) {
  const trimmed = model.trim();
  const allowed = getAvailableProviderModels(providerId);
  if (!trimmed || !allowed.includes(trimmed)) {
    return null;
  }
  runtimeModels.set(providerId, trimmed);
  return getProviderStatus(providerId);
}
function getActiveProviderKey(providerId) {
  const runtime = runtimeCredentials.get(providerId);
  if (runtime?.apiKey) {
    return { apiKey: runtime.apiKey, source: "runtime" };
  }
  const envKey = process.env[PROVIDER_META[providerId].envKeyName]?.trim();
  if (envKey && envKey.length > 0) {
    return { apiKey: envKey, source: "env" };
  }
  return { apiKey: null, source: "none" };
}
function setRuntimeProviderKey(providerId, apiKey, options) {
  const trimmed = apiKey.trim();
  runtimeCredentials.set(providerId, {
    apiKey: trimmed,
    validatedAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  if (!options?.skipPersistence && credentialPersistence) {
    try {
      credentialPersistence.saveKey(providerId, trimmed);
    } catch {
    }
  }
  return getProviderStatus(providerId);
}
function clearRuntimeProviderKey(providerId, options) {
  runtimeCredentials.delete(providerId);
  if (!options?.skipPersistence && credentialPersistence) {
    try {
      credentialPersistence.deleteKey(providerId);
    } catch {
    }
  }
  return getProviderStatus(providerId);
}
function getProviderStatus(providerId) {
  const meta = PROVIDER_META[providerId];
  const model = getConfiguredProviderModel(providerId);
  const availableModels = getAvailableProviderModels(providerId);
  const runtime = runtimeCredentials.get(providerId);
  if (runtime?.apiKey) {
    return {
      providerId,
      displayName: meta.displayName,
      vendor: meta.vendor,
      configured: true,
      source: "runtime",
      maskedHint: maskApiKey(runtime.apiKey),
      model,
      availableModels,
      validatedAt: runtime.validatedAt
    };
  }
  const envKey = process.env[meta.envKeyName]?.trim();
  if (envKey && envKey.length > 0) {
    return {
      providerId,
      displayName: meta.displayName,
      vendor: meta.vendor,
      configured: true,
      source: "env",
      maskedHint: maskApiKey(envKey),
      model,
      availableModels,
      validatedAt: null
    };
  }
  return {
    providerId,
    displayName: meta.displayName,
    vendor: meta.vendor,
    configured: false,
    source: "none",
    maskedHint: null,
    model,
    availableModels,
    validatedAt: null
  };
}
function getAllProviderStatuses() {
  return SERVER_PROVIDER_IDS.map((id) => getProviderStatus(id));
}

// server/responseParser.ts
function splitParagraphs(text) {
  return text.replace(/\r\n/g, "\n").split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
}
function extractFirstSentence(text) {
  const normalized = text.replace(/\s+/g, " ").trim();
  const match = normalized.match(/^(.{12,180}?[.!?])(?:\s|$)/);
  if (match) {
    return match[1].trim();
  }
  if (normalized.length <= 140) {
    return normalized;
  }
  return `${normalized.slice(0, 140).trimEnd()}\u2026`;
}
function cleanHeadingPrefix(line) {
  return line.replace(/^#{1,4}\s+/, "").replace(/^\*\*|\*\*$/g, "").trim();
}
function estimateReadingDurationSeconds(text) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(12, Math.round(words / 2.5));
}
function buildLiveResponsePayload(options) {
  const origin = options.origin ?? "openai";
  const vendorLabel = options.vendorLabel ?? (origin === "anthropic" ? "Anthropic" : origin === "xai" ? "xAI" : origin === "google" ? "Google" : "OpenAI");
  const original = options.rawText.trim();
  const paragraphs = splitParagraphs(original);
  const firstBlock = paragraphs[0] ?? original;
  const cleanedFirstBlock = cleanHeadingPrefix(firstBlock);
  const headline = extractFirstSentence(cleanedFirstBlock);
  let summary;
  if (paragraphs.length > 1) {
    const openingIsHeadingOnly = firstBlock.startsWith("#") || cleanedFirstBlock.length < 70 && !/[.!?]$/.test(cleanedFirstBlock);
    if (openingIsHeadingOnly && paragraphs[1]) {
      summary = paragraphs[1].replace(/\s+/g, " ").trim();
    } else if (cleanedFirstBlock.length > headline.length + 18) {
      summary = cleanedFirstBlock;
    } else {
      summary = [cleanedFirstBlock, paragraphs[1]].join(" ").replace(/\s+/g, " ").trim();
    }
  } else {
    summary = original;
  }
  if (summary.length > 360) {
    summary = `${summary.slice(0, 360).trimEnd()}\u2026`;
  }
  const fullSections = [];
  for (let i = 0; i < paragraphs.length; i += 1) {
    const block = paragraphs[i];
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length >= 2 && (/^#{1,4}\s+/.test(lines[0]) || /^\*\*[^*]+\*\*$/.test(lines[0]))) {
      fullSections.push({
        heading: cleanHeadingPrefix(lines[0]),
        body: lines.slice(1).join("\n")
      });
    } else if (lines.length === 1 && /^#{1,4}\s+/.test(lines[0]) && i + 1 < paragraphs.length) {
      fullSections.push({
        heading: cleanHeadingPrefix(lines[0]),
        body: paragraphs[i + 1]
      });
      i += 1;
    } else {
      fullSections.push({ body: block });
    }
  }
  return {
    id: options.id,
    model: options.model,
    rawText: original,
    headline,
    summary,
    fullSections: fullSections.length > 0 ? fullSections : [{ body: original }],
    audioDurationSeconds: estimateReadingDurationSeconds(original),
    note: `${vendorLabel} \xB7 ${options.model} \xB7 Live response`,
    origin
  };
}

// server/providers/anthropicAdapter.ts
var AUDIO_SYSTEM_PROMPT = "You are AUDIO, a calm, independent, minimalist desktop AI assistant. Respond clearly, directly, and thoughtfully without filler, hype, or unnecessary exclamation marks. When covering multiple points, organize them into brief, well-spaced paragraphs with concise headings where helpful.";
function createClient(apiKey) {
  return new import_sdk.default({
    apiKey,
    timeout: 3e4,
    maxRetries: 1
  });
}
function normalizeAnthropicTurns(messages) {
  const normalized = [];
  for (const msg of messages) {
    const trimmed = msg.content.trim();
    if (!trimmed) {
      continue;
    }
    if (normalized.length === 0 && msg.role !== "user") {
      continue;
    }
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = `${String(prev.content)}

${trimmed}`;
    } else {
      normalized.push({ role: msg.role, content: trimmed });
    }
  }
  return normalized;
}
var anthropicServerAdapter = {
  id: "anthropic",
  displayName: "Claude",
  vendor: "Anthropic",
  initialize() {
  },
  getModel() {
    return getConfiguredProviderModel("anthropic");
  },
  async validateApiKey(apiKey) {
    const client = createClient(apiKey);
    await client.models.list({ limit: 1 });
  },
  async generateResponse(options) {
    const client = createClient(options.apiKey);
    const turns = normalizeAnthropicTurns(options.messages);
    if (turns.length === 0 || turns[turns.length - 1].role !== "user") {
      const badReq = new Error("Invalid conversation turn ordering");
      badReq.status = 400;
      throw badReq;
    }
    const message = await client.messages.create({
      model: options.model,
      max_tokens: 2048,
      system: AUDIO_SYSTEM_PROMPT,
      messages: turns
    });
    const textParts = [];
    for (const block of message.content) {
      if (block.type === "text" && block.text) {
        textParts.push(block.text);
      }
    }
    const content = textParts.join("\n\n").trim();
    if (!content) {
      const emptyError = new Error("Empty Claude response content");
      emptyError.code = "empty_response";
      throw emptyError;
    }
    return buildLiveResponsePayload({
      id: message.id || `anthropic-${Date.now()}`,
      model: message.model || options.model,
      rawText: content,
      origin: "anthropic",
      vendorLabel: "Anthropic"
    });
  },
  normalizeError(error) {
    return normalizeProviderError("Anthropic", error);
  }
};

// server/providers/geminiAdapter.ts
var import_genai = require("@google/genai");
var AUDIO_SYSTEM_PROMPT2 = "You are AUDIO, a calm, independent, minimalist desktop AI assistant. Respond clearly, directly, and thoughtfully without filler, hype, or unnecessary exclamation marks. When covering multiple points, organize them into brief, well-spaced paragraphs with concise headings where helpful.";
function createClient2(apiKey) {
  return new import_genai.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function buildGeminiInput(messages) {
  const cleaned = messages.map((msg) => ({ role: msg.role, text: msg.content.trim() })).filter((msg) => msg.text.length > 0);
  if (cleaned.length <= 1) {
    return cleaned[0]?.text ?? "";
  }
  return cleaned.map(
    (turn) => turn.role === "user" ? {
      type: "user_input",
      content: [{ type: "text", text: turn.text }]
    } : {
      type: "model_output",
      content: [{ type: "text", text: turn.text }]
    }
  );
}
var geminiServerAdapter = {
  id: "google",
  displayName: "Gemini",
  vendor: "Google",
  initialize() {
  },
  getModel() {
    return getConfiguredProviderModel("google");
  },
  async validateApiKey(apiKey) {
    const client = createClient2(apiKey);
    const pager = await client.models.list({ config: { pageSize: 1 } });
    void pager;
  },
  async generateResponse(options) {
    const client = createClient2(options.apiKey);
    const input = buildGeminiInput(options.messages);
    const interaction = await client.interactions.create({
      model: options.model,
      input,
      system_instruction: AUDIO_SYSTEM_PROMPT2,
      store: false
    });
    const content = interaction.output_text?.trim() ?? "";
    if (!content) {
      const emptyError = new Error("Empty Gemini interaction output");
      emptyError.code = "empty_response";
      throw emptyError;
    }
    return buildLiveResponsePayload({
      id: interaction.id || `google-${Date.now()}`,
      model: options.model,
      rawText: content,
      origin: "google",
      vendorLabel: "Google"
    });
  },
  normalizeError(error) {
    return normalizeProviderError("Google", error);
  }
};

// server/providers/openaiAdapter.ts
var import_openai = __toESM(require("openai"), 1);
var AUDIO_SYSTEM_PROMPT3 = "You are AUDIO, a calm, independent, minimalist desktop AI assistant. Respond clearly, directly, and thoughtfully without filler, hype, or unnecessary exclamation marks. When covering multiple points, organize them into brief, well-spaced paragraphs with concise headings where helpful.";
function createClient3(apiKey) {
  return new import_openai.default({
    apiKey,
    timeout: 3e4,
    maxRetries: 1
  });
}
var openaiServerAdapter = {
  id: "openai",
  displayName: "GPT",
  vendor: "OpenAI",
  initialize() {
  },
  getModel() {
    return getConfiguredProviderModel("openai");
  },
  async validateApiKey(apiKey) {
    const client = createClient3(apiKey);
    await client.models.list();
  },
  async generateResponse(options) {
    const client = createClient3(options.apiKey);
    const completion = await client.chat.completions.create({
      model: options.model,
      messages: [
        { role: "system", content: AUDIO_SYSTEM_PROMPT3 },
        ...options.messages.map((msg) => ({
          role: msg.role,
          content: msg.content
        }))
      ]
    });
    const content = completion.choices[0]?.message?.content?.trim() ?? "";
    if (!content) {
      const emptyError = new Error("Empty completion content");
      emptyError.code = "empty_response";
      throw emptyError;
    }
    return buildLiveResponsePayload({
      id: completion.id || `openai-${Date.now()}`,
      model: completion.model || options.model,
      rawText: content,
      origin: "openai",
      vendorLabel: "OpenAI"
    });
  },
  normalizeError(error) {
    return normalizeProviderError("OpenAI", error);
  }
};

// server/providers/xaiAdapter.ts
var import_openai2 = __toESM(require("openai"), 1);
var XAI_API_BASE_URL = "https://api.x.ai/v1";
var AUDIO_SYSTEM_PROMPT4 = "You are AUDIO, a calm, independent, minimalist desktop AI assistant. Respond clearly, directly, and thoughtfully without filler, hype, or unnecessary exclamation marks. When covering multiple points, organize them into brief, well-spaced paragraphs with concise headings where helpful.";
function createClient4(apiKey) {
  return new import_openai2.default({
    apiKey,
    baseURL: XAI_API_BASE_URL,
    timeout: 3e4,
    maxRetries: 1
  });
}
var xaiServerAdapter = {
  id: "xai",
  displayName: "Grok",
  vendor: "xAI",
  initialize() {
  },
  getModel() {
    return getConfiguredProviderModel("xai");
  },
  async validateApiKey(apiKey) {
    const client = createClient4(apiKey);
    await client.models.list();
  },
  async generateResponse(options) {
    const client = createClient4(options.apiKey);
    const completion = await client.chat.completions.create({
      model: options.model,
      messages: [
        { role: "system", content: AUDIO_SYSTEM_PROMPT4 },
        ...options.messages.map((msg) => ({
          role: msg.role,
          content: msg.content
        }))
      ]
    });
    const content = completion.choices[0]?.message?.content?.trim() ?? "";
    if (!content) {
      const emptyError = new Error("Empty Grok completion content");
      emptyError.code = "empty_response";
      throw emptyError;
    }
    return buildLiveResponsePayload({
      id: completion.id || `xai-${Date.now()}`,
      model: completion.model || options.model,
      rawText: content,
      origin: "xai",
      vendorLabel: "xAI"
    });
  },
  normalizeError(error) {
    return normalizeProviderError("xAI", error);
  }
};

// server/providers/providerRegistry.ts
var ADAPTERS = {
  openai: openaiServerAdapter,
  anthropic: anthropicServerAdapter,
  xai: xaiServerAdapter,
  google: geminiServerAdapter
};
var initialized = false;
function initializeServerProviders() {
  if (initialized) {
    return;
  }
  for (const adapter of Object.values(ADAPTERS)) {
    adapter.initialize();
  }
  initialized = true;
}
function getServerProviderAdapter(providerId) {
  return ADAPTERS[providerId];
}

// server/summarizationEngine.ts
var import_sdk2 = __toESM(require("@anthropic-ai/sdk"), 1);
var import_genai2 = require("@google/genai");
var import_crypto = __toESM(require("crypto"), 1);
var import_openai3 = __toESM(require("openai"), 1);

// server/summarizationParser.ts
function countWords(text) {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).filter(Boolean).length;
}
function normalizeWhitespace(value) {
  return value.replace(/\s+/g, " ").trim();
}
function deduplicateStrings(items, maxItems) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const item of items) {
    const cleaned = normalizeWhitespace(item);
    if (!cleaned) {
      continue;
    }
    const key = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxItems) {
      break;
    }
  }
  return result;
}
function cleanStringArray(raw, maxItems, maxChars) {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items = [];
  for (const entry of raw) {
    if (typeof entry !== "string") {
      continue;
    }
    const trimmed = entry.replace(/^[-*•]\s+/, "").trim();
    if (!trimmed) {
      continue;
    }
    items.push(trimmed.slice(0, maxChars));
  }
  return deduplicateStrings(items, maxItems);
}
function cleanExamples(raw, maxItems) {
  if (!Array.isArray(raw)) {
    return [];
  }
  const examples = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const labelRaw = entry.label;
    const contentRaw = entry.content;
    if (typeof contentRaw !== "string" || !contentRaw.trim()) {
      continue;
    }
    const label = typeof labelRaw === "string" && labelRaw.trim().length > 0 ? normalizeWhitespace(labelRaw).slice(0, 80) : `Example ${examples.length + 1}`;
    const content = contentRaw.trim().slice(0, 600);
    examples.push({ label, content });
    if (examples.length >= maxItems) {
      break;
    }
  }
  return examples;
}
function buildSummaryTextForDuration(summary) {
  const parts = [summary.title, summary.overview, ...summary.importantPoints];
  if (summary.steps?.length) {
    parts.push(...summary.steps);
  }
  if (summary.examples?.length) {
    parts.push(...summary.examples.map((ex) => `${ex.label}: ${ex.content}`));
  }
  if (summary.takeaway) {
    parts.push(summary.takeaway);
  }
  return parts.join(". ");
}
function extractJsonString(raw) {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}
function parseModelStructuredSummary(options) {
  const engine = options.engine ?? "openai";
  const engineLabel = engine === "anthropic" ? "Anthropic" : engine === "xai" ? "xAI" : engine === "google" ? "Google" : "OpenAI";
  let parsed;
  try {
    parsed = JSON.parse(extractJsonString(options.rawJson));
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) {
    return null;
  }
  const obj = parsed;
  const rawTitle = typeof obj.title === "string" ? normalizeWhitespace(obj.title) : "";
  const rawOverview = typeof obj.overview === "string" ? normalizeWhitespace(obj.overview) : "";
  if (!rawTitle || !rawOverview) {
    return null;
  }
  const maxPoints = options.mode === "detailed" ? 8 : options.mode === "takeaways" ? 6 : 5;
  const importantPoints = cleanStringArray(obj.importantPoints, maxPoints, 320);
  const steps = cleanStringArray(obj.steps, 8, 320);
  const examples = cleanExamples(obj.examples, 4);
  const rawTakeaway = typeof obj.takeaway === "string" ? normalizeWhitespace(obj.takeaway).slice(0, 300) : "";
  const rawUncertainty = typeof obj.uncertaintyNote === "string" ? normalizeWhitespace(obj.uncertaintyNote).slice(0, 300) : "";
  const takeaway = rawTakeaway && rawTakeaway.toLowerCase() !== rawOverview.toLowerCase() ? rawTakeaway : void 0;
  const sourceWordCount = countWords(options.originalResponse);
  const summaryText = buildSummaryTextForDuration({
    title: rawTitle,
    overview: rawOverview,
    importantPoints,
    steps: steps.length > 0 ? steps : void 0,
    examples: examples.length > 0 ? examples : void 0,
    takeaway
  });
  const modeLabel = {
    short: "Short summary",
    detailed: "Detailed summary",
    simplify: "Simplified",
    examples: "Examples",
    takeaways: "Key takeaways"
  };
  return {
    mode: options.mode,
    title: rawTitle.slice(0, 120),
    overview: rawOverview.slice(0, 420),
    importantPoints,
    ...steps.length > 0 ? { steps } : {},
    ...examples.length > 0 ? { examples } : {},
    ...takeaway ? { takeaway } : {},
    ...rawUncertainty ? { uncertaintyNote: rawUncertainty } : {},
    engine,
    model: options.model,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    estimatedDurationSeconds: estimateReadingDurationSeconds(summaryText),
    sourceWordCount,
    note: `${modeLabel[options.mode]} \xB7 ${engineLabel} \xB7 ${options.model}`
  };
}

// server/localSummarizer.ts
var UNCERTAINTY_PATTERN = /\b(may|might|could|possibly|likely|unlikely|uncertain|unclear|estimated|approximately|approx\.?|roughly\s+\d|around\s+\d|depends on|not guaranteed|no consensus|appears to|seems to|suggests|potentially|caveat|limitation|risk|trade-?off|unknown|unverified)\b/i;
var EXAMPLE_PATTERN = /\b(for example|for instance|e\.g\.|such as|consider|suppose|imagine|say you|in practice|like when|as an illustration)\b/i;
var FORMULA_PATTERN = /(\$.+?\$|\\[a-zA-Z]+\{|[=≈≠≤≥∑∫√±×÷→⇒λμσπΔ∇ρε]|O\([^)]+\)|\b[a-zA-Z]\([a-zA-Z0-9,\s]+\)\s*=|\b[a-zA-Z]\^[0-9a-zA-Z(+-]+)/;
var STEP_LINE_PATTERN = /^(?:step\s+\d+[:.)\-]?\s*|\d+[.)]\s+)/i;
var BULLET_LINE_PATTERN = /^(?:[-*•])\s+/;
var HEADING_LINE_PATTERN = /^(?:#{1,4}\s+(.+)|\*\*([^*]{3,80})\*\*)$/;
var MODE_LABELS = {
  short: "Short summary",
  detailed: "Detailed summary",
  simplify: "Simplified",
  examples: "Examples",
  takeaways: "Key takeaways"
};
function cleanInlineMarkdown(line) {
  return line.replace(/^#{1,4}\s+/, "").replace(/\*\*([^*]+)\*\*/g, "$1").trim();
}
function splitSections(raw) {
  const blocks = raw.replace(/\r\n/g, "\n").split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  const sections = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    const firstLineHeading = lines[0]?.match(HEADING_LINE_PATTERN);
    if (firstLineHeading && lines.length >= 2) {
      sections.push({
        heading: (firstLineHeading[1] ?? firstLineHeading[2]).trim(),
        body: lines.slice(1).join("\n")
      });
    } else if (firstLineHeading && lines.length === 1 && i + 1 < blocks.length) {
      sections.push({
        heading: (firstLineHeading[1] ?? firstLineHeading[2]).trim(),
        body: blocks[i + 1]
      });
      i += 1;
    } else {
      sections.push({ body: block });
    }
  }
  return sections;
}
function splitIntoSentences(text) {
  const withoutCodeFenceMarkers = text.replace(/```[a-zA-Z0-9_-]*\n?/g, "\n").replace(/\n```/g, "\n");
  const protectedText = withoutCodeFenceMarkers.replace(/\be\.g\./gi, "e__g__").replace(/\bi\.e\./gi, "i__e__").replace(/\bvs\./gi, "vs__").replace(/\bapprox\./gi, "approx__").replace(/\bDr\./g, "Dr__").replace(/\betc\./gi, "etc__").replace(/(\d)\.(\d)/g, "$1__DOT__$2");
  const rawChunks = protectedText.split(/\n+/).filter((line) => !HEADING_LINE_PATTERN.test(line.trim())).flatMap(
    (line) => line.replace(/^(\s*\d+)\.\s+/, "$1__NUMDOT__ ").split(/(?<=[.!?])\s+(?=[A-Z0-9`$(\[\\])/)
  );
  return rawChunks.map(
    (chunk) => chunk.replace(/__NUMDOT__/g, ".").replace(/e__g__/g, "e.g.").replace(/i__e__/g, "i.e.").replace(/vs__/g, "vs.").replace(/approx__/g, "approx.").replace(/Dr__/g, "Dr.").replace(/etc__/g, "etc.").replace(/__DOT__/g, ".").replace(/\s+/g, " ").trim()
  ).filter((chunk) => chunk.length > 0 && !/^\d+[.)]?$/.test(chunk));
}
function extractSteps(raw) {
  const lines = raw.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
  const numbered = [];
  for (const line of lines) {
    if (STEP_LINE_PATTERN.test(line)) {
      const cleaned = line.replace(STEP_LINE_PATTERN, "").replace(/\*\*([^*]+)\*\*/g, "$1").trim();
      if (cleaned) {
        numbered.push(cleaned);
      }
    }
  }
  if (numbered.length >= 2) {
    return numbered.slice(0, 8);
  }
  return [];
}
function extractBullets(raw) {
  const lines = raw.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = [];
  for (const line of lines) {
    if (BULLET_LINE_PATTERN.test(line)) {
      const cleaned = line.replace(BULLET_LINE_PATTERN, "").replace(/\*\*([^*]+)\*\*/g, "$1").trim();
      if (cleaned) {
        bullets.push(cleaned);
      }
    }
  }
  return bullets;
}
function extractExamples(sections, raw) {
  const examples = [];
  const seen = /* @__PURE__ */ new Set();
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let codeMatch;
  while ((codeMatch = codeBlockRegex.exec(raw)) !== null && examples.length < 3) {
    const lang = codeMatch[1]?.trim();
    const snippet = codeMatch[2].trim();
    if (snippet && !seen.has(snippet)) {
      seen.add(snippet);
      examples.push({
        label: lang ? `Code example (${lang})` : "Code example",
        content: snippet.slice(0, 500)
      });
    }
  }
  for (const section of sections) {
    if (examples.length >= 4) {
      break;
    }
    if (section.heading && /\b(example|worked|illustration|case|application)\b/i.test(section.heading)) {
      const content = cleanInlineMarkdown(section.body).slice(0, 500);
      if (content && !seen.has(content)) {
        seen.add(content);
        examples.push({
          label: section.heading,
          content
        });
      }
    }
  }
  const sentences = splitIntoSentences(raw);
  for (const sentence of sentences) {
    if (examples.length >= 4) {
      break;
    }
    if (sentence.length < 24 || sentence.length > 360) {
      continue;
    }
    if (EXAMPLE_PATTERN.test(sentence)) {
      const cleaned = cleanInlineMarkdown(sentence);
      if (!seen.has(cleaned) && !examples.some((ex) => ex.content.includes(cleaned.slice(0, 36)))) {
        seen.add(cleaned);
        examples.push({
          label: FORMULA_PATTERN.test(cleaned) ? "Applied formula" : "From the response",
          content: cleaned
        });
      }
    }
  }
  return examples;
}
function extractUncertaintyNote(sentences) {
  const candidates = sentences.filter(
    (s) => s.length >= 20 && s.length <= 280 && UNCERTAINTY_PATTERN.test(s)
  );
  if (candidates.length === 0) {
    return void 0;
  }
  const priority = candidates.find(
    (s) => /\b(uncertain|unclear|no consensus|not guaranteed|unknown|unverified|caveat|limitation|risk|depends on|may|might)\b/i.test(
      s
    )
  );
  return cleanInlineMarkdown(priority ?? candidates[0]);
}
function trimToWordBoundary(text, maxChars) {
  if (text.length <= maxChars) {
    return text;
  }
  const sliced = text.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace > 18 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[\s,;:—–-]+$/, "").replace(/\s+(?:by|of|in|to|for|and|the|with|from|a|an|or|on|at)$/i, "")}\u2026`;
}
function deriveTitle(question, sections, overview) {
  const firstHeading = sections[0]?.heading;
  if (firstHeading && firstHeading.length >= 6 && firstHeading.length <= 96) {
    return cleanInlineMarkdown(firstHeading);
  }
  if (overview.length <= 84 && overview.length >= 10) {
    return overview;
  }
  if (question && question.trim().length > 0) {
    const q = question.trim().replace(/\?+$/, "");
    if (q.length <= 78) {
      return q;
    }
    return trimToWordBoundary(q, 76);
  }
  return trimToWordBoundary(overview, 74);
}
function normalizeKey(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function scoreSentence(sentence, index, total) {
  let score = 0;
  if (index === 0) score += 2.5;
  if (index === total - 1 && total > 2) score += 1.2;
  if (FORMULA_PATTERN.test(sentence)) score += 3;
  if (/\d/.test(sentence)) score += 1.1;
  if (/`[^`]+`/.test(sentence)) score += 1.2;
  if (sentence.length >= 40 && sentence.length <= 210) score += 1;
  if (/\b(therefore|in short|key|critical|always|never|must|result|means|because)\b/i.test(sentence)) {
    score += 1;
  }
  return score;
}
function simplifySentence(sentence) {
  if (FORMULA_PATTERN.test(sentence) || sentence.length <= 130) {
    return sentence;
  }
  const cleaned = sentence.replace(/\s+\((?!e\.g\.|i\.e\.)[^)]{12,60}\)/g, "").trim();
  return cleaned.length >= 25 ? cleaned : sentence;
}
function generateLocalStructuredSummary(options) {
  const original = options.originalResponse.trim();
  const sourceWordCount = countWords(original);
  const sections = splitSections(original);
  const sentences = splitIntoSentences(original);
  const steps = extractSteps(original);
  const bullets = extractBullets(original);
  const examples = extractExamples(sections, original);
  const uncertaintyNote = extractUncertaintyNote(sentences);
  const isVeryShort = sourceWordCount <= 48 && sentences.length <= 2 && steps.length === 0;
  const firstSentence = sentences[0] && !HEADING_LINE_PATTERN.test(sentences[0]) ? cleanInlineMarkdown(sentences[0]) : cleanInlineMarkdown(sections[0]?.body ?? original);
  let overview = firstSentence;
  if (options.mode === "simplify") {
    overview = simplifySentence(firstSentence);
  } else if (options.mode === "examples" && examples.length === 0) {
    overview = `The original response does not contain explicit examples. Core statement: ${firstSentence}`;
  } else if (options.mode === "detailed" && sentences.length > 1 && sourceWordCount > 60) {
    overview = firstSentence;
  }
  let title = deriveTitle(options.question, sections, firstSentence);
  if (normalizeKey(title) === normalizeKey(overview) && options.question && options.question.trim().length > 0) {
    const cleanQ = options.question.trim().replace(/\?+$/, "");
    title = cleanQ.length <= 72 ? cleanQ : `${cleanQ.slice(0, 72).trimEnd()}\u2026`;
  }
  const usedKeys = /* @__PURE__ */ new Set([normalizeKey(overview)]);
  const usedSubstrings = [normalizeKey(overview)];
  const isDuplicateOfExisting = (candidate) => {
    const key = normalizeKey(candidate);
    if (!key) return true;
    if (usedKeys.has(key)) return true;
    for (const existing of usedSubstrings) {
      if (existing.length >= 24 && key.includes(existing)) return true;
      if (key.length >= 24 && existing.includes(key)) return true;
    }
    return false;
  };
  const markUsed = (text) => {
    const key = normalizeKey(text);
    if (!key) return;
    usedKeys.add(key);
    usedSubstrings.push(key);
  };
  const pushUnique = (target, candidate, max) => {
    const cleaned = cleanInlineMarkdown(candidate);
    if (!cleaned || cleaned.length < 10) return;
    if (isDuplicateOfExisting(cleaned)) return;
    if (target.length >= max) return;
    markUsed(cleaned);
    target.push(cleaned);
  };
  const includeSteps = steps.length >= 2 && (options.mode === "detailed" || options.mode === "short" || options.mode === "simplify");
  const includeExamples = examples.length > 0 && (options.mode === "examples" || options.mode === "detailed" || options.mode === "simplify");
  if (includeSteps) {
    for (const step of steps) markUsed(step);
  }
  if (includeExamples) {
    for (const ex of examples) markUsed(ex.content);
  }
  let takeaway;
  if (!isVeryShort && sentences.length >= 3 && options.mode !== "examples") {
    const lastSentence = cleanInlineMarkdown(sentences[sentences.length - 1]);
    const isSameAsUncertainty = Boolean(uncertaintyNote) && normalizeKey(lastSentence) === normalizeKey(uncertaintyNote);
    if (lastSentence.length >= 20 && lastSentence.length <= 260 && !isSameAsUncertainty && !isDuplicateOfExisting(lastSentence) && !HEADING_LINE_PATTERN.test(sentences[sentences.length - 1])) {
      takeaway = lastSentence;
      markUsed(lastSentence);
    }
  }
  if (uncertaintyNote) {
    markUsed(uncertaintyNote);
  }
  const importantPoints = [];
  if (!isVeryShort) {
    const rankedSentences = sentences.map((sentence, idx) => ({
      sentence,
      idx,
      score: scoreSentence(sentence, idx, sentences.length)
    })).sort((a, b) => b.score - a.score || a.idx - b.idx);
    const sectionLeadPoints = sections.map((section) => {
      if (section.heading) {
        if (/\b(step-?by-?step|algorithm|procedure|steps|worked example|example|limitations|uncertainty|caveats)\b/i.test(section.heading)) {
          return "";
        }
        const lead2 = splitIntoSentences(section.body)[0] ?? section.body;
        if (STEP_LINE_PATTERN.test(lead2)) return "";
        if (isDuplicateOfExisting(lead2)) return "";
        return `${section.heading}: ${lead2}`;
      }
      const lead = splitIntoSentences(section.body)[0] ?? "";
      return STEP_LINE_PATTERN.test(lead) ? "" : lead;
    }).filter(Boolean);
    const formulaSentences = sentences.filter(
      (s) => FORMULA_PATTERN.test(s) && !STEP_LINE_PATTERN.test(s)
    );
    if (options.mode === "short") {
      for (const f of formulaSentences) pushUnique(importantPoints, f, 4);
      for (const lead of sectionLeadPoints) pushUnique(importantPoints, lead, 4);
      for (const item of bullets) pushUnique(importantPoints, item, 4);
      for (const ranked of rankedSentences) pushUnique(importantPoints, ranked.sentence, 3);
    } else if (options.mode === "detailed") {
      for (const lead of sectionLeadPoints) pushUnique(importantPoints, lead, 7);
      for (const item of bullets) pushUnique(importantPoints, item, 8);
      for (const f of formulaSentences) pushUnique(importantPoints, f, 8);
      for (const ranked of rankedSentences) pushUnique(importantPoints, ranked.sentence, 8);
    } else if (options.mode === "simplify") {
      const shortestFirst = [...rankedSentences].filter((r) => r.sentence.length <= 220 && !STEP_LINE_PATTERN.test(r.sentence)).sort((a, b) => a.idx - b.idx);
      for (const f of formulaSentences) pushUnique(importantPoints, f, 5);
      for (const item of shortestFirst) {
        pushUnique(importantPoints, simplifySentence(item.sentence), 5);
      }
      if (importantPoints.length < 2) {
        for (const item of sectionLeadPoints) {
          pushUnique(importantPoints, simplifySentence(item), 4);
        }
      }
    } else if (options.mode === "examples") {
      for (const f of formulaSentences) pushUnique(importantPoints, f, 3);
      for (const lead of sectionLeadPoints) pushUnique(importantPoints, lead, 3);
    } else if (options.mode === "takeaways") {
      for (const f of formulaSentences) pushUnique(importantPoints, f, 6);
      for (const item of sectionLeadPoints) pushUnique(importantPoints, item, 6);
      for (const item of bullets) pushUnique(importantPoints, item, 6);
      for (const ranked of rankedSentences) pushUnique(importantPoints, ranked.sentence, 5);
    }
  }
  const summaryBodyText = buildSummaryTextForDuration({
    title,
    overview,
    importantPoints,
    steps: includeSteps ? steps : void 0,
    examples: includeExamples ? examples : void 0,
    takeaway
  });
  const originLabel = options.responseOrigin === "sample" ? "Demonstration data \xB7 Extractive summary" : isVeryShort ? "Concise answer \xB7 No extra AI call" : "Local extractive summary";
  return {
    mode: options.mode,
    title: title.slice(0, 120),
    overview: overview.slice(0, 460),
    importantPoints,
    ...includeSteps ? { steps } : {},
    ...includeExamples ? { examples } : {},
    ...takeaway ? { takeaway } : {},
    ...uncertaintyNote ? { uncertaintyNote } : {},
    engine: "local",
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    estimatedDurationSeconds: estimateReadingDurationSeconds(summaryBodyText),
    sourceWordCount,
    note: `${MODE_LABELS[options.mode]} \xB7 ${originLabel}`
  };
}

// server/summarizationEngine.ts
var SHORT_RESPONSE_WORD_THRESHOLD = 45;
var MAX_CACHE_ENTRIES = 128;
var MODE_INSTRUCTIONS = {
  short: "Produce a crisp, listenable short summary. Include a concise title, one-sentence overview, 2\u20134 importantPoints (omit if answer is tiny), steps only if clearly procedural, examples only if explicitly present, and an optional single-sentence takeaway.",
  detailed: "Produce a comprehensive structured summary covering every major point, formula, constraint, and section of the original response. Include up to 8 importantPoints, steps if procedural/derivation-based, examples if present in the source, and a concise takeaway.",
  simplify: "Rewrite the explanation in clear, plain, accessible language using shorter sentences without sacrificing factual, mathematical, or technical precision. Preserve formulas and exact numbers verbatim while clarifying surrounding prose.",
  examples: "Focus on practical examples, concrete cases, analogies, or worked code/math demonstrations strictly grounded in the original response. NEVER invent external facts or unverified examples; if the source contains no explicit examples, state that plainly in overview and leave examples empty.",
  takeaways: "Distill only the essential conclusions, rules, decisions, formulas, and caveats into sharp, memorable bullet points under importantPoints. Keep overview to one crisp sentence and avoid repeating points."
};
var BASE_SUMMARIZER_SYSTEM_PROMPT = `You are AUDIO's dedicated Intelligent Summarization Engine.
Your sole job is to transform an original AI response into a clear, accurate, listenable JSON summary without losing meaning.

Strict factual rules:
1. NEVER invent facts, numbers, citations, benchmarks, or examples that are absent from the original response.
2. Preserve important formulas, equations, mathematical notation, units, numerical values, code identifiers, and technical terminology verbatim.
3. Preserve uncertainty, caveats, assumptions, or hedged claims in uncertaintyNote (or inline). Do not turn uncertain statements into absolutes.
4. Adapt the structure to the question \u2014 omit steps, examples, takeaway, or uncertaintyNote whenever they are not relevant or not supported by the source.
5. Avoid repetition across title, overview, importantPoints, and takeaway.
6. Return ONLY valid JSON matching this exact shape:
{
  "title": "concise editorial title (no trailing period unless needed)",
  "overview": "one clear sentence answering the question",
  "importantPoints": ["key point 1", "key point 2"],
  "steps": ["optional step 1", "optional step 2"],
  "examples": [{"label": "Short label", "content": "example grounded in source"}],
  "takeaway": "optional concise closing insight",
  "uncertaintyNote": "optional caveat/uncertainty preserved from source"
}
Use empty arrays or omit optional keys when not applicable.`;
var summaryCache = /* @__PURE__ */ new Map();
function buildCacheKey(input) {
  return import_crypto.default.createHash("sha256").update(
    JSON.stringify({
      q: (input.question ?? "").trim(),
      r: input.originalResponse.trim(),
      m: input.mode,
      e: input.engine,
      mod: input.model
    })
  ).digest("hex");
}
function storeInCache(key, summary) {
  if (summaryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = summaryCache.keys().next().value;
    if (oldestKey) {
      summaryCache.delete(oldestKey);
    }
  }
  summaryCache.set(key, summary);
}
function selectSummarizationEngine(input, wordCount) {
  if (input.forceEngine === "local" || input.responseOrigin === "sample") {
    return { engine: "local", apiKey: null, model: "local-extractive" };
  }
  if (input.forceEngine !== "openai" && input.forceEngine !== "anthropic" && input.forceEngine !== "xai" && input.forceEngine !== "google" && input.mode === "short" && wordCount <= SHORT_RESPONSE_WORD_THRESHOLD) {
    return { engine: "local", apiKey: null, model: "local-extractive" };
  }
  const candidateOrder = input.forceEngine === "anthropic" ? ["anthropic"] : input.forceEngine === "openai" ? ["openai"] : input.forceEngine === "xai" ? ["xai"] : input.forceEngine === "google" ? ["google"] : input.responseOrigin === "anthropic" ? ["anthropic", "google", "openai", "xai"] : input.responseOrigin === "xai" ? ["xai", "google", "openai", "anthropic"] : input.responseOrigin === "google" ? ["google", "openai", "anthropic", "xai"] : ["openai", "google", "anthropic", "xai"];
  for (const candidate of candidateOrder) {
    const active = getActiveProviderKey(candidate);
    if (active.apiKey) {
      return {
        engine: candidate,
        apiKey: active.apiKey,
        model: getConfiguredProviderModel(candidate)
      };
    }
  }
  return { engine: "local", apiKey: null, model: "local-extractive" };
}
async function runModelSummarization(options) {
  if (options.engine === "anthropic") {
    const client2 = new import_sdk2.default({
      apiKey: options.apiKey,
      timeout: 3e4,
      maxRetries: 1
    });
    const response = await client2.messages.create({
      model: options.model,
      max_tokens: 1500,
      system: BASE_SUMMARIZER_SYSTEM_PROMPT,
      messages: [{ role: "user", content: options.userPrompt }]
    });
    const textParts = [];
    for (const block of response.content) {
      if (block.type === "text" && block.text) {
        textParts.push(block.text);
      }
    }
    return {
      rawJson: textParts.join("\n").trim(),
      resolvedModel: response.model || options.model
    };
  }
  if (options.engine === "google") {
    const client2 = new import_genai2.GoogleGenAI({
      apiKey: options.apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
    const interaction = await client2.interactions.create({
      model: options.model,
      input: options.userPrompt,
      system_instruction: BASE_SUMMARIZER_SYSTEM_PROMPT,
      response_format: { type: "text", mime_type: "application/json" },
      store: false
    });
    return {
      rawJson: interaction.output_text?.trim() ?? "",
      resolvedModel: options.model
    };
  }
  const client = new import_openai3.default({
    apiKey: options.apiKey,
    ...options.engine === "xai" ? { baseURL: XAI_API_BASE_URL } : {},
    timeout: 3e4,
    maxRetries: 1
  });
  const completion = await client.chat.completions.create({
    model: options.model,
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: BASE_SUMMARIZER_SYSTEM_PROMPT },
      { role: "user", content: options.userPrompt }
    ]
  });
  return {
    rawJson: completion.choices[0]?.message?.content?.trim() ?? "",
    resolvedModel: completion.model || options.model
  };
}
async function summarizeResponse(input) {
  const original = input.originalResponse.trim();
  const wordCount = countWords(original);
  const selected = selectSummarizationEngine(input, wordCount);
  const cacheKey = buildCacheKey({
    question: input.question,
    originalResponse: original,
    mode: input.mode,
    engine: selected.engine,
    model: selected.model
  });
  const cached = summaryCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  if (selected.engine === "local" || !selected.apiKey) {
    const localSummary = generateLocalStructuredSummary({
      question: input.question,
      originalResponse: original,
      mode: input.mode,
      responseOrigin: input.responseOrigin
    });
    storeInCache(cacheKey, localSummary);
    return localSummary;
  }
  const userPromptParts = [
    `Summary mode: ${input.mode}`,
    `Mode instructions: ${MODE_INSTRUCTIONS[input.mode]}`
  ];
  if (input.question && input.question.trim()) {
    userPromptParts.push(`User question:
${input.question.trim().slice(0, 2e3)}`);
  }
  userPromptParts.push(
    `Original response (source of truth \u2014 preserve verbatim facts, formulas, numbers, and uncertainty):
${original}`
  );
  const { rawJson, resolvedModel } = await runModelSummarization({
    engine: selected.engine,
    apiKey: selected.apiKey,
    model: selected.model,
    userPrompt: userPromptParts.join("\n\n")
  });
  if (!rawJson) {
    const emptyError = new Error("Empty summarization output");
    emptyError.code = "empty_response";
    throw emptyError;
  }
  const parsed = parseModelStructuredSummary({
    rawJson,
    mode: input.mode,
    originalResponse: original,
    model: resolvedModel,
    engine: selected.engine
  });
  if (!parsed) {
    const fallbackSummary = generateLocalStructuredSummary({
      question: input.question,
      originalResponse: original,
      mode: input.mode,
      responseOrigin: input.responseOrigin
    });
    storeInCache(cacheKey, fallbackSummary);
    return fallbackSummary;
  }
  storeInCache(cacheKey, parsed);
  return parsed;
}

// server/summarizationTypes.ts
function isSummaryMode(value) {
  return value === "short" || value === "detailed" || value === "simplify" || value === "examples" || value === "takeaways";
}

// server.ts
var import_meta = {};
function resolveCurrentDir() {
  if (typeof __dirname === "string" && __dirname.length > 0) {
    return __dirname;
  }
  if (typeof import_meta?.url === "string" && import_meta.url.startsWith("file:")) {
    return import_path.default.dirname((0, import_url.fileURLToPath)(import_meta.url));
  }
  return process.cwd();
}
var currentDir = resolveCurrentDir();
var DEFAULT_PORT = Number(process.env.PORT) || 3e3;
var MAX_MESSAGES = 40;
var MAX_MESSAGE_CHARS = 16e3;
var MAX_SUMMARY_SOURCE_CHARS = 32e3;
var MAX_SUMMARY_QUESTION_CHARS = 2e3;
function sanitizeIncomingMessages(raw) {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) {
    return null;
  }
  const messages = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) {
      return null;
    }
    const role = item.role;
    const content = item.content;
    if (role !== "user" && role !== "assistant" || typeof content !== "string") {
      return null;
    }
    const trimmed = content.trim();
    if (!trimmed) {
      continue;
    }
    messages.push({
      role,
      content: trimmed.slice(0, MAX_MESSAGE_CHARS)
    });
  }
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return null;
  }
  return messages;
}
function isLoopbackOriginOrEmpty(originHeader) {
  if (!originHeader) {
    return true;
  }
  try {
    const parsed = new URL(originHeader);
    return parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  } catch {
    return false;
  }
}
function isLoopbackHostHeader(hostHeader) {
  if (!hostHeader) {
    return true;
  }
  const normalized = hostHeader.trim().toLowerCase();
  const hostname = normalized.startsWith("[") ? normalized.slice(0, normalized.indexOf("]") + 1) : normalized.split(":")[0];
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]";
}
async function startAudioServer(options = {}) {
  const port = options.port ?? DEFAULT_PORT;
  const host = options.host ?? "0.0.0.0";
  const isProduction = options.isProduction ?? process.env.NODE_ENV === "production";
  const distDir = options.staticDir ?? import_path.default.resolve(currentDir, "dist");
  const restrictToLoopback = options.restrictToLoopback ?? false;
  const requireStaticDir = options.requireStaticDir ?? false;
  if (isProduction && requireStaticDir && !import_fs.default.existsSync(import_path.default.join(distDir, "index.html"))) {
    throw new Error(`Missing production frontend assets at ${distDir}. Run npm run build first.`);
  }
  initializeServerProviders();
  const app2 = (0, import_express.default)();
  app2.disable("x-powered-by");
  app2.use(import_express.default.json({ limit: "512kb" }));
  app2.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (restrictToLoopback) {
      if (!isLoopbackHostHeader(req.headers.host) || !isLoopbackOriginOrEmpty(req.headers.origin)) {
        res.status(403).json({
          code: "BAD_REQUEST",
          message: "Blocked cross-origin request to local AUDIO desktop backend."
        });
        return;
      }
    }
    next();
  });
  app2.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      mode: isProduction ? "production" : "development",
      uptimeSeconds: Math.round(process.uptime())
    });
  });
  app2.get("/api/providers", (_req, res) => {
    res.json({ providers: getAllProviderStatuses() });
  });
  app2.get("/api/providers/:providerId/status", (req, res) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: "BAD_REQUEST",
        message: "Unsupported AI provider requested."
      });
      return;
    }
    res.json(getProviderStatus(providerId));
  });
  app2.post("/api/providers/:providerId/key", async (req, res) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: "BAD_REQUEST",
        message: "Unsupported AI provider requested."
      });
      return;
    }
    const adapter = getServerProviderAdapter(providerId);
    const rawKey = req.body?.apiKey;
    if (typeof rawKey !== "string") {
      res.status(400).json({
        code: "BAD_REQUEST",
        message: `Please provide a ${adapter.vendor} API key string.`
      });
      return;
    }
    const trimmedKey = rawKey.trim();
    if (trimmedKey.length < 16 || /\s/.test(trimmedKey)) {
      res.status(400).json({
        code: "INVALID_KEY",
        message: `That does not look like a valid ${adapter.vendor} API key. Check for missing characters or extra spaces.`
      });
      return;
    }
    try {
      await adapter.validateApiKey(trimmedKey);
      const status = setRuntimeProviderKey(providerId, trimmedKey);
      res.json(status);
    } catch (error) {
      const normalized = adapter.normalizeError(error);
      res.status(normalized.status).json({
        code: normalized.code,
        message: normalized.message
      });
    }
  });
  app2.delete("/api/providers/:providerId/key", (req, res) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: "BAD_REQUEST",
        message: "Unsupported AI provider requested."
      });
      return;
    }
    res.json(clearRuntimeProviderKey(providerId));
  });
  app2.put("/api/providers/:providerId/model", (req, res) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: "BAD_REQUEST",
        message: "Unsupported AI provider requested."
      });
      return;
    }
    const rawModel = req.body?.model;
    if (typeof rawModel !== "string" || !rawModel.trim()) {
      res.status(400).json({
        code: "BAD_REQUEST",
        message: "Please provide a valid model identifier."
      });
      return;
    }
    const updated = setRuntimeProviderModel(providerId, rawModel);
    if (!updated) {
      res.status(400).json({
        code: "BAD_REQUEST",
        message: `That model is not in the supported list for ${getProviderVendorLabel(providerId)}.`
      });
      return;
    }
    res.json(updated);
  });
  app2.post("/api/chat/:providerId", async (req, res) => {
    const providerId = req.params.providerId;
    if (!isServerProviderId(providerId)) {
      res.status(404).json({
        code: "BAD_REQUEST",
        message: "Unsupported AI provider requested."
      });
      return;
    }
    const adapter = getServerProviderAdapter(providerId);
    const { apiKey } = getActiveProviderKey(providerId);
    if (!apiKey) {
      res.status(401).json({
        code: "MISSING_KEY",
        message: `No ${adapter.vendor} API key is configured. Open Settings to add and validate your key.`
      });
      return;
    }
    const messages = sanitizeIncomingMessages(
      req.body?.messages
    );
    if (!messages) {
      res.status(400).json({
        code: "BAD_REQUEST",
        message: "Please submit a non-empty question with valid conversation history."
      });
      return;
    }
    const model = adapter.getModel();
    try {
      const responsePayload = await adapter.generateResponse({
        apiKey,
        model,
        messages
      });
      res.json(responsePayload);
    } catch (error) {
      const normalized = adapter.normalizeError(error);
      res.status(normalized.status).json({
        code: normalized.code,
        message: normalized.message
      });
    }
  });
  app2.post("/api/summarize", async (req, res) => {
    const body = req.body ?? {};
    const originalResponse = typeof body.originalResponse === "string" ? body.originalResponse.trim() : "";
    if (!originalResponse) {
      res.status(400).json({
        code: "BAD_REQUEST",
        message: "A non-empty original response is required for summarization."
      });
      return;
    }
    if (originalResponse.length > MAX_SUMMARY_SOURCE_CHARS) {
      res.status(400).json({
        code: "BAD_REQUEST",
        message: "The original response exceeds the maximum length supported for summarization."
      });
      return;
    }
    if (!isSummaryMode(body.mode)) {
      res.status(400).json({
        code: "BAD_REQUEST",
        message: "Unsupported summary mode requested."
      });
      return;
    }
    const question = typeof body.question === "string" ? body.question.trim().slice(0, MAX_SUMMARY_QUESTION_CHARS) : void 0;
    const responseOrigin = isServerProviderId(body.responseOrigin) || body.responseOrigin === "sample" ? body.responseOrigin : void 0;
    try {
      const summary = await summarizeResponse({
        question,
        originalResponse,
        mode: body.mode,
        responseOrigin
      });
      res.json(summary);
    } catch (error) {
      const label = responseOrigin && isServerProviderId(responseOrigin) ? getProviderVendorLabel(responseOrigin) : "OpenAI";
      const normalized = normalizeProviderError(label, error);
      res.status(normalized.status).json({
        code: normalized.code,
        message: normalized.message
      });
    }
  });
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true"
      },
      appType: "spa"
    });
    app2.use(vite.middlewares);
  } else if (import_fs.default.existsSync(distDir)) {
    app2.use(import_express.default.static(distDir));
    app2.get("*", (_req, res) => {
      res.sendFile(import_path.default.join(distDir, "index.html"));
    });
  }
  return new Promise((resolve, reject) => {
    const server = app2.listen(port, host, () => {
      const addr = server.address();
      const boundPort = addr?.port ?? port;
      console.log(`AUDIO server listening on http://${host === "0.0.0.0" ? "localhost" : host}:${boundPort}`);
      resolve({
        app: app2,
        server,
        port: boundPort,
        host,
        close: () => new Promise((closeResolve) => {
          server.closeAllConnections?.();
          server.close(() => closeResolve());
        })
      });
    });
    server.on("error", reject);
  });
}
function isDirectCliExecution() {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  if (typeof import_meta?.url === "string" && import_meta.url.startsWith("file:")) {
    return import_path.default.resolve(entry) === import_path.default.resolve((0, import_url.fileURLToPath)(import_meta.url));
  }
  return false;
}
if (isDirectCliExecution()) {
  startAudioServer().catch((err) => {
    console.error("Failed to start AUDIO server:", err instanceof Error ? err.message : "Unknown error");
    process.exit(1);
  });
}

// electron/credentialVault.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_path = __toESM(require("node:path"), 1);
function readVaultFile(filePath) {
  try {
    if (!import_node_fs.default.existsSync(filePath)) {
      return { version: 1, algorithm: "electron-safe-storage", entries: {} };
    }
    const raw = import_node_fs.default.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    if (parsed.version !== 1 || parsed.algorithm !== "electron-safe-storage" || typeof parsed.entries !== "object" || parsed.entries === null) {
      return { version: 1, algorithm: "electron-safe-storage", entries: {} };
    }
    const sanitizedEntries = {};
    for (const providerId of SERVER_PROVIDER_IDS) {
      const value = parsed.entries[providerId];
      if (typeof value === "string" && value.length > 0 && value.length < 16384) {
        sanitizedEntries[providerId] = value;
      }
    }
    return {
      version: 1,
      algorithm: "electron-safe-storage",
      entries: sanitizedEntries
    };
  } catch {
    return { version: 1, algorithm: "electron-safe-storage", entries: {} };
  }
}
function writeVaultFileAtomic(filePath, vault) {
  const dir = import_node_path.default.dirname(filePath);
  import_node_fs.default.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    import_node_fs.default.writeFileSync(tmpPath, JSON.stringify(vault, null, 2), { encoding: "utf-8", mode: 384 });
    import_node_fs.default.renameSync(tmpPath, filePath);
  } catch (error) {
    try {
      if (import_node_fs.default.existsSync(tmpPath)) {
        import_node_fs.default.unlinkSync(tmpPath);
      }
    } catch {
    }
    throw error;
  }
}
function createDesktopCredentialVault(options) {
  const { vaultFilePath, encryption } = options;
  function canEncrypt() {
    try {
      return encryption.isAvailable();
    } catch {
      return false;
    }
  }
  return {
    getStorageMode() {
      return canEncrypt() ? "os-encrypted" : "session-memory";
    },
    loadAll() {
      if (!canEncrypt()) {
        return {};
      }
      const vault = readVaultFile(vaultFilePath);
      const result = {};
      for (const providerId of SERVER_PROVIDER_IDS) {
        const encoded = vault.entries[providerId];
        if (!encoded) {
          continue;
        }
        try {
          const decrypted = encryption.decrypt(Buffer.from(encoded, "base64")).trim();
          if (decrypted.length > 0) {
            result[providerId] = decrypted;
          }
        } catch {
        }
      }
      return result;
    },
    setKey(providerId, apiKey) {
      if (!isServerProviderId(providerId)) {
        return;
      }
      if (!canEncrypt()) {
        return;
      }
      const trimmed = apiKey.trim();
      if (!trimmed) {
        return;
      }
      const vault = readVaultFile(vaultFilePath);
      const encrypted = encryption.encrypt(trimmed);
      vault.entries[providerId] = encrypted.toString("base64");
      writeVaultFileAtomic(vaultFilePath, vault);
    },
    deleteKey(providerId) {
      if (!isServerProviderId(providerId)) {
        return;
      }
      if (!import_node_fs.default.existsSync(vaultFilePath)) {
        return;
      }
      const vault = readVaultFile(vaultFilePath);
      if (!(providerId in vault.entries)) {
        return;
      }
      delete vault.entries[providerId];
      writeVaultFileAtomic(vaultFilePath, vault);
    },
    clearAll() {
      try {
        if (import_node_fs.default.existsSync(vaultFilePath)) {
          import_node_fs.default.unlinkSync(vaultFilePath);
        }
      } catch {
      }
    }
  };
}

// electron/desktopTypes.ts
var DEFAULT_GLOBAL_SHORTCUT = "CommandOrControl+Shift+Space";
var DEFAULT_DESKTOP_SETTINGS = {
  alwaysOnTop: true,
  globalShortcut: DEFAULT_GLOBAL_SHORTCUT,
  minimizeToTrayOnClose: true,
  launchOnStartup: false,
  notificationsEnabled: true,
  showInTaskbarWhenCompact: true
};
var IPC_CHANNELS = {
  GET_STATE: "audio:desktop:get-state",
  SET_MODE: "audio:desktop:set-mode",
  UPDATE_SETTINGS: "audio:desktop:update-settings",
  WINDOW_HIDE: "audio:desktop:window-hide",
  WINDOW_CLOSE: "audio:desktop:window-close",
  WINDOW_MINIMIZE_TO_TRAY: "audio:desktop:window-minimize-to-tray",
  SHOW_NOTIFICATION: "audio:desktop:show-notification",
  QUIT_APP: "audio:desktop:quit-app",
  GET_UPDATE_STATE: "audio:desktop:get-update-state",
  CHECK_FOR_UPDATES: "audio:desktop:check-for-updates",
  DOWNLOAD_UPDATE: "audio:desktop:download-update",
  INSTALL_UPDATE: "audio:desktop:install-update",
  DISMISS_UPDATE: "audio:desktop:dismiss-update",
  EVENT_MODE_CHANGED: "audio:desktop:event-mode-changed",
  EVENT_FOCUS_INPUT: "audio:desktop:event-focus-input",
  EVENT_SETTINGS_CHANGED: "audio:desktop:event-settings-changed",
  EVENT_VISIBILITY_CHANGED: "audio:desktop:event-visibility-changed",
  EVENT_UPDATE_CHANGED: "audio:desktop:event-update-changed"
};

// electron/shortcutUtils.ts
var MODIFIER_ALIASES = {
  ctrl: "CommandOrControl",
  control: "CommandOrControl",
  cmdorctrl: "CommandOrControl",
  commandorcontrol: "CommandOrControl",
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  super: "Super",
  meta: "Super",
  win: "Super",
  command: "CommandOrControl"
};
var MODIFIER_ORDER = ["CommandOrControl", "Alt", "Shift", "Super"];
var KEY_ALIASES = {
  " ": "Space",
  spacebar: "Space",
  space: "Space",
  esc: "Escape",
  escape: "Escape",
  enter: "Return",
  return: "Return",
  up: "Up",
  arrowup: "Up",
  down: "Down",
  arrowdown: "Down",
  left: "Left",
  arrowleft: "Left",
  right: "Right",
  arrowright: "Right",
  tab: "Tab",
  backspace: "Backspace",
  delete: "Delete",
  del: "Delete",
  insert: "Insert",
  home: "Home",
  end: "End",
  pageup: "PageUp",
  pagedown: "PageDown",
  plus: "Plus",
  minus: "-",
  "/": "/",
  "\\": "\\",
  ";": ";",
  "'": "'",
  ",": ",",
  ".": ".",
  "`": "`",
  "[": "[",
  "]": "]"
};
var VALID_SINGLE_KEYS = /* @__PURE__ */ new Set([
  ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)),
  ...Array.from({ length: 10 }, (_, i) => String(i)),
  ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
  "Space",
  "Escape",
  "Return",
  "Tab",
  "Up",
  "Down",
  "Left",
  "Right",
  "Backspace",
  "Delete",
  "Insert",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  "Plus",
  "-",
  "/",
  "\\",
  ";",
  "'",
  ",",
  ".",
  "`",
  "[",
  "]"
]);
var RESERVED_ACCELERATORS = /* @__PURE__ */ new Set([
  "Alt+F4",
  "Alt+Tab",
  "Alt+Shift+Tab",
  "Alt+Escape",
  "CommandOrControl+Alt+Delete",
  "CommandOrControl+Shift+Escape",
  "CommandOrControl+Escape",
  "CommandOrControl+C",
  "CommandOrControl+V",
  "CommandOrControl+X",
  "CommandOrControl+Z",
  "CommandOrControl+Y",
  "CommandOrControl+A",
  "CommandOrControl+S",
  "CommandOrControl+W",
  "CommandOrControl+Q",
  "CommandOrControl+Tab",
  "CommandOrControl+Shift+Tab",
  "Super+L",
  "Super+D",
  "Super+E",
  "Super+R",
  "Super+Tab"
]);
function normalizePrimaryKey(token) {
  const lower = token.toLowerCase();
  if (lower in KEY_ALIASES) {
    return KEY_ALIASES[lower];
  }
  if (/^[a-z]$/i.test(token)) {
    return token.toUpperCase();
  }
  if (/^[0-9]$/.test(token)) {
    return token;
  }
  if (/^f([1-9]|1[0-2])$/i.test(token)) {
    return token.toUpperCase();
  }
  return null;
}
function formatAcceleratorForWindows(accelerator) {
  return accelerator.split("+").map((part) => {
    if (part === "CommandOrControl") return "Ctrl";
    if (part === "Super") return "Win";
    if (part === "Return") return "Enter";
    return part;
  }).join(" + ");
}
function validateAndNormalizeShortcut(rawInput) {
  if (typeof rawInput !== "string") {
    return {
      valid: false,
      accelerator: "",
      displayLabel: "",
      error: "Shortcut must be a text combination like Ctrl + Shift + Space."
    };
  }
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 64) {
    return {
      valid: false,
      accelerator: "",
      displayLabel: "",
      error: "Enter a valid shortcut combination such as Ctrl + Shift + Space."
    };
  }
  const parts = trimmed.split("+").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) {
    return {
      valid: false,
      accelerator: "",
      displayLabel: "",
      error: "Include at least one modifier key (Ctrl, Alt, or Shift) with a primary key."
    };
  }
  const modifiers = /* @__PURE__ */ new Set();
  const primaryKeys = [];
  for (const part of parts) {
    const alias = MODIFIER_ALIASES[part.toLowerCase()];
    if (alias) {
      modifiers.add(alias);
      continue;
    }
    const key = normalizePrimaryKey(part);
    if (!key || !VALID_SINGLE_KEYS.has(key)) {
      return {
        valid: false,
        accelerator: "",
        displayLabel: "",
        error: `Unsupported key "${part}" in global shortcut.`
      };
    }
    primaryKeys.push(key);
  }
  if (modifiers.size === 0 || primaryKeys.length !== 1) {
    return {
      valid: false,
      accelerator: "",
      displayLabel: "",
      error: "Use one or more modifier keys plus exactly one primary key."
    };
  }
  const primaryKey = primaryKeys[0];
  const onlyShift = modifiers.size === 1 && modifiers.has("Shift");
  if (onlyShift && !/^F([1-9]|1[0-2])$/.test(primaryKey)) {
    return {
      valid: false,
      accelerator: "",
      displayLabel: "",
      error: "Shift alone interferes with typing. Add Ctrl or Alt (e.g., Ctrl + Shift + Space)."
    };
  }
  const orderedModifiers = MODIFIER_ORDER.filter((mod) => modifiers.has(mod));
  const accelerator = [...orderedModifiers, primaryKey].join("+");
  if (RESERVED_ACCELERATORS.has(accelerator)) {
    return {
      valid: false,
      accelerator,
      displayLabel: formatAcceleratorForWindows(accelerator),
      error: `${formatAcceleratorForWindows(accelerator)} is reserved by Windows or standard editing shortcuts.`
    };
  }
  return {
    valid: true,
    accelerator,
    displayLabel: formatAcceleratorForWindows(accelerator),
    error: null
  };
}
function sanitizePersistedShortcut(raw) {
  const result = validateAndNormalizeShortcut(raw);
  return result.valid ? result.accelerator : DEFAULT_GLOBAL_SHORTCUT;
}

// electron/windowState.ts
var MODE_WINDOW_SPECS = {
  compact: {
    defaultWidth: 632,
    defaultHeight: 236,
    minWidth: 440,
    minHeight: 170,
    resizable: false
  },
  expanded: {
    defaultWidth: 1160,
    defaultHeight: 760,
    minWidth: 760,
    minHeight: 540,
    resizable: true
  },
  minimized: {
    defaultWidth: 324,
    defaultHeight: 68,
    minWidth: 300,
    minHeight: 64,
    resizable: false
  }
};
var MIN_VISIBLE_PX = 80;
function isDesktopMode(value) {
  return value === "compact" || value === "expanded" || value === "minimized";
}
function isValidBounds(value) {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const b = value;
  return typeof b.x === "number" && Number.isFinite(b.x) && typeof b.y === "number" && Number.isFinite(b.y) && typeof b.width === "number" && Number.isFinite(b.width) && b.width > 0 && typeof b.height === "number" && Number.isFinite(b.height) && b.height > 0;
}
function computeDefaultBoundsForMode(mode, primaryWorkArea) {
  const spec = MODE_WINDOW_SPECS[mode];
  const width = Math.min(spec.defaultWidth, Math.max(spec.minWidth, primaryWorkArea.width - 32));
  const height = Math.min(spec.defaultHeight, Math.max(spec.minHeight, primaryWorkArea.height - 32));
  const clampedWidth = Math.min(width, primaryWorkArea.width);
  const clampedHeight = Math.min(height, primaryWorkArea.height);
  if (mode === "minimized") {
    return {
      x: Math.round(primaryWorkArea.x + (primaryWorkArea.width - clampedWidth) / 2),
      y: Math.round(primaryWorkArea.y + primaryWorkArea.height - clampedHeight - 28),
      width: Math.round(clampedWidth),
      height: Math.round(clampedHeight)
    };
  }
  const verticalBias = mode === "compact" ? 0.36 : 0.5;
  return {
    x: Math.round(primaryWorkArea.x + (primaryWorkArea.width - clampedWidth) / 2),
    y: Math.round(primaryWorkArea.y + (primaryWorkArea.height - clampedHeight) * verticalBias),
    width: Math.round(clampedWidth),
    height: Math.round(clampedHeight)
  };
}
function intersectionArea(a, b) {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= left || bottom <= top) {
    return 0;
  }
  return (right - left) * (bottom - top);
}
function clampBoundsToWorkArea(bounds, mode, workArea) {
  const spec = MODE_WINDOW_SPECS[mode];
  const width = Math.round(
    Math.min(Math.max(bounds.width, spec.minWidth), Math.max(spec.minWidth, workArea.width))
  );
  const height = Math.round(
    Math.min(Math.max(bounds.height, spec.minHeight), Math.max(spec.minHeight, workArea.height))
  );
  const effectiveWidth = Math.min(width, workArea.width);
  const effectiveHeight = Math.min(height, workArea.height);
  const maxX = workArea.x + Math.max(0, workArea.width - effectiveWidth);
  const maxY = workArea.y + Math.max(0, workArea.height - effectiveHeight);
  return {
    x: Math.round(Math.min(Math.max(bounds.x, workArea.x), maxX)),
    y: Math.round(Math.min(Math.max(bounds.y, workArea.y), maxY)),
    width: effectiveWidth,
    height: effectiveHeight
  };
}
function resolveRestorableBounds(saved, mode, displays, primaryWorkArea) {
  if (!saved || !isValidBounds(saved)) {
    return computeDefaultBoundsForMode(mode, primaryWorkArea);
  }
  const spec = MODE_WINDOW_SPECS[mode];
  const normalizedSaved = spec.resizable ? saved : {
    x: saved.x,
    y: saved.y,
    width: spec.defaultWidth,
    height: spec.defaultHeight
  };
  const candidates = displays.length > 0 ? displays : [primaryWorkArea];
  let bestDisplay = null;
  let bestOverlap = 0;
  for (const display of candidates) {
    const overlap = intersectionArea(normalizedSaved, display);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestDisplay = display;
    }
  }
  const minRequiredArea = Math.min(
    normalizedSaved.width * normalizedSaved.height * 0.2,
    MIN_VISIBLE_PX * MIN_VISIBLE_PX
  );
  if (!bestDisplay || bestOverlap < minRequiredArea) {
    return computeDefaultBoundsForMode(mode, primaryWorkArea);
  }
  return clampBoundsToWorkArea(normalizedSaved, mode, bestDisplay);
}
function createDefaultPersistedState() {
  return {
    version: 1,
    settings: { ...DEFAULT_DESKTOP_SETTINGS },
    lastMode: "compact",
    bounds: {
      compact: null,
      expanded: null,
      minimized: null
    }
  };
}
function sanitizePersistedState(raw) {
  const defaults = createDefaultPersistedState();
  if (typeof raw !== "object" || raw === null) {
    return defaults;
  }
  const record = raw;
  const rawSettings = typeof record.settings === "object" && record.settings !== null ? record.settings : {};
  const settings = {
    alwaysOnTop: typeof rawSettings.alwaysOnTop === "boolean" ? rawSettings.alwaysOnTop : DEFAULT_DESKTOP_SETTINGS.alwaysOnTop,
    globalShortcut: sanitizePersistedShortcut(rawSettings.globalShortcut),
    minimizeToTrayOnClose: typeof rawSettings.minimizeToTrayOnClose === "boolean" ? rawSettings.minimizeToTrayOnClose : DEFAULT_DESKTOP_SETTINGS.minimizeToTrayOnClose,
    launchOnStartup: typeof rawSettings.launchOnStartup === "boolean" ? rawSettings.launchOnStartup : DEFAULT_DESKTOP_SETTINGS.launchOnStartup,
    notificationsEnabled: typeof rawSettings.notificationsEnabled === "boolean" ? rawSettings.notificationsEnabled : DEFAULT_DESKTOP_SETTINGS.notificationsEnabled,
    showInTaskbarWhenCompact: typeof rawSettings.showInTaskbarWhenCompact === "boolean" ? rawSettings.showInTaskbarWhenCompact : DEFAULT_DESKTOP_SETTINGS.showInTaskbarWhenCompact
  };
  const rawBounds = typeof record.bounds === "object" && record.bounds !== null ? record.bounds : {};
  const bounds = {
    compact: isValidBounds(rawBounds.compact) ? rawBounds.compact : null,
    expanded: isValidBounds(rawBounds.expanded) ? rawBounds.expanded : null,
    minimized: isValidBounds(rawBounds.minimized) ? rawBounds.minimized : null
  };
  const lastMode = isDesktopMode(record.lastMode) ? record.lastMode : "compact";
  return {
    version: 1,
    settings,
    lastMode,
    bounds
  };
}

// electron/ipcValidation.ts
var MAX_NOTIFICATION_TITLE_CHARS = 120;
var MAX_NOTIFICATION_BODY_CHARS = 240;
var ALLOWED_SETTINGS_KEYS = /* @__PURE__ */ new Set([
  "alwaysOnTop",
  "globalShortcut",
  "minimizeToTrayOnClose",
  "launchOnStartup",
  "notificationsEnabled",
  "showInTaskbarWhenCompact"
]);
function isTrustedSenderUrl(senderUrl, allowedOrigins2) {
  if (!senderUrl || typeof senderUrl !== "string") {
    return false;
  }
  try {
    const parsed = new URL(senderUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return allowedOrigins2.includes(parsed.origin);
  } catch {
    return false;
  }
}
function validateModePayload(raw) {
  if (!isDesktopMode(raw)) {
    return {
      ok: false,
      error: "Invalid desktop window mode."
    };
  }
  return { ok: true, value: raw };
}
function validateSettingsPatchPayload(raw) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      error: "Settings update must be a plain object."
    };
  }
  const record = raw;
  const patch = {};
  for (const key of Object.keys(record)) {
    if (!ALLOWED_SETTINGS_KEYS.has(key)) {
      return {
        ok: false,
        error: `Unsupported desktop setting: ${key}.`
      };
    }
    const value = record[key];
    if (key === "globalShortcut") {
      const check = validateAndNormalizeShortcut(value);
      if (!check.valid) {
        return {
          ok: false,
          error: check.error ?? "Invalid global shortcut."
        };
      }
      patch.globalShortcut = check.accelerator;
      continue;
    }
    if (typeof value !== "boolean") {
      return {
        ok: false,
        error: `Setting "${key}" must be a boolean.`
      };
    }
    if (key === "alwaysOnTop") patch.alwaysOnTop = value;
    else if (key === "minimizeToTrayOnClose") patch.minimizeToTrayOnClose = value;
    else if (key === "launchOnStartup") patch.launchOnStartup = value;
    else if (key === "notificationsEnabled") patch.notificationsEnabled = value;
    else if (key === "showInTaskbarWhenCompact") patch.showInTaskbarWhenCompact = value;
  }
  return { ok: true, value: patch };
}
function stripControlChars(input) {
  return input.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}
function validateNotificationPayload(raw) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      error: "Notification payload must be a plain object."
    };
  }
  const record = raw;
  if (typeof record.title !== "string" || typeof record.body !== "string") {
    return {
      ok: false,
      error: "Notification title and body must be strings."
    };
  }
  const title = stripControlChars(record.title).slice(0, MAX_NOTIFICATION_TITLE_CHARS);
  const body = stripControlChars(record.body).slice(0, MAX_NOTIFICATION_BODY_CHARS);
  if (!title || !body) {
    return {
      ok: false,
      error: "Notification title and body cannot be empty."
    };
  }
  return {
    ok: true,
    value: { title, body }
  };
}

// electron/updateState.ts
var UPDATE_CHECK_INITIAL_DELAY_MS = 1e4;
var UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1e3;
var MAX_RELEASE_NOTES_CHARS = 800;
function parseSemver(raw) {
  const cleaned = raw.trim().replace(/^v/i, "");
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
  if (!match) {
    return null;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null
  };
}
function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    return null;
  }
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.prerelease === pb.prerelease) return 0;
  if (pa.prerelease === null) return 1;
  if (pb.prerelease === null) return -1;
  return pa.prerelease.localeCompare(pb.prerelease);
}
function isNewerVersion(candidate, current) {
  const comparison = compareSemver(candidate, current);
  return comparison !== null && comparison > 0;
}
function sanitizeReleaseNotes(rawNotes) {
  if (!rawNotes) {
    return null;
  }
  let combined = "";
  if (typeof rawNotes === "string") {
    combined = rawNotes;
  } else if (Array.isArray(rawNotes)) {
    combined = rawNotes.map((entry) => {
      if (typeof entry === "string") return entry;
      if (typeof entry === "object" && entry !== null) {
        const note = entry.note;
        return typeof note === "string" ? note : "";
      }
      return "";
    }).filter(Boolean).join("\n\n");
  } else {
    return null;
  }
  const stripped = combined.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!stripped) {
    return null;
  }
  return stripped.length > MAX_RELEASE_NOTES_CHARS ? `${stripped.slice(0, MAX_RELEASE_NOTES_CHARS - 1).trimEnd()}\u2026` : stripped;
}
function formatUpdaterError(error) {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "Unable to check for updates right now.";
  const lower = raw.toLowerCase();
  if (lower.includes("enotfound") || lower.includes("econnrefused") || lower.includes("etimedout") || lower.includes("econnreset") || lower.includes("err_internet_disconnected") || lower.includes("err_name_not_resolved") || lower.includes("network")) {
    return "Unable to reach GitHub Releases. Check your internet connection and try again.";
  }
  if (lower.includes("404") || lower.includes("cannot find latest.yml") || lower.includes("no published versions")) {
    return "No published Windows release metadata was found on GitHub yet.";
  }
  if (lower.includes("sha512") || lower.includes("checksum") || lower.includes("integrity")) {
    return "Update verification failed (checksum mismatch). The download was discarded for safety.";
  }
  if (lower.includes("signature") || lower.includes("authenticode")) {
    return "Update signature could not be verified. The download was discarded for safety.";
  }
  if (lower.includes("rate limit") || lower.includes("403")) {
    return "GitHub temporarily rate-limited update checks. Please try again later.";
  }
  if (lower.includes("invalid") && (lower.includes("yaml") || lower.includes("yml") || lower.includes("metadata"))) {
    return "Release metadata on GitHub could not be read. Try again later or download manually.";
  }
  return "Could not complete the update check. You can retry or download the latest release from GitHub.";
}
function deriveCapabilityFlags(state, supported) {
  if (!supported) {
    return { canCheck: false, canDownload: false, canInstall: false };
  }
  return {
    canCheck: state !== "checking" && state !== "downloading",
    canDownload: state === "available" || state === "error",
    canInstall: state === "downloaded"
  };
}
function createInitialUpdateStatus(options) {
  const unsupportedReason = options.supported ? null : options.unsupportedReason ?? "Automatic updates run in packaged Windows builds.";
  return {
    state: "idle",
    currentVersion: options.currentVersion,
    availableVersion: null,
    releaseName: null,
    releaseNotes: null,
    downloadPercent: 0,
    bytesPerSecond: 0,
    transferredBytes: 0,
    totalBytes: 0,
    lastCheckedAt: null,
    dismissedVersion: null,
    errorMessage: null,
    supported: options.supported,
    unsupportedReason,
    ...deriveCapabilityFlags("idle", options.supported)
  };
}
function transitionUpdateStatus(prev, patch) {
  const nextState = patch.state ?? prev.state;
  const supported = patch.supported ?? prev.supported;
  const merged = {
    ...prev,
    ...patch,
    state: nextState,
    supported,
    ...deriveCapabilityFlags(nextState, supported)
  };
  if (merged.state === "error" && !merged.availableVersion) {
    merged.canDownload = false;
  }
  return merged;
}

// electron/updater.ts
function createDesktopUpdateController(options) {
  const platform = options.platform ?? process.platform;
  const supported = options.isPackaged && platform === "win32";
  const unsupportedReason = !options.isPackaged ? "Automatic updates are active in installed Windows builds." : platform !== "win32" ? "Automatic updates are currently configured for Windows x64." : null;
  let status = createInitialUpdateStatus({
    currentVersion: options.currentVersion,
    supported,
    unsupportedReason
  });
  let updater = null;
  let listenersBound = false;
  let checkInFlight = false;
  let downloadInFlight = false;
  let initialTimer = null;
  let periodicTimer = null;
  let lastCheckWasManual = false;
  function emit(next) {
    status = next;
    options.onStatusChange({ ...status });
  }
  function ensureUpdater() {
    if (!supported) {
      return null;
    }
    if (updater) {
      return updater;
    }
    updater = options.loadAutoUpdater();
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;
    updater.allowPrerelease = false;
    if (!listenersBound) {
      listenersBound = true;
      updater.on("checking-for-update", () => {
        emit(
          transitionUpdateStatus(status, {
            state: "checking",
            errorMessage: null
          })
        );
      });
      updater.on("update-available", (info) => {
        const version = typeof info?.version === "string" ? info.version.trim() : "";
        if (!version || !isNewerVersion(version, options.currentVersion)) {
          emit(
            transitionUpdateStatus(status, {
              state: "up-to-date",
              availableVersion: null,
              releaseName: null,
              releaseNotes: null,
              lastCheckedAt: (/* @__PURE__ */ new Date()).toISOString(),
              errorMessage: null
            })
          );
          return;
        }
        const releaseNotes = sanitizeReleaseNotes(info.releaseNotes);
        const releaseName = typeof info.releaseName === "string" && info.releaseName.trim() ? info.releaseName.trim() : `AUDIO v${version}`;
        const wasDismissed = status.dismissedVersion === version;
        emit(
          transitionUpdateStatus(status, {
            state: "available",
            availableVersion: version,
            releaseName,
            releaseNotes,
            downloadPercent: 0,
            bytesPerSecond: 0,
            transferredBytes: 0,
            totalBytes: 0,
            lastCheckedAt: (/* @__PURE__ */ new Date()).toISOString(),
            errorMessage: null
          })
        );
        if (!wasDismissed && !lastCheckWasManual) {
          options.onNotifyUser?.(
            `AUDIO v${version} is available`,
            "Open Settings or click Download update when you are ready."
          );
        }
      });
      updater.on("update-not-available", () => {
        emit(
          transitionUpdateStatus(status, {
            state: "up-to-date",
            availableVersion: null,
            releaseName: null,
            releaseNotes: null,
            lastCheckedAt: (/* @__PURE__ */ new Date()).toISOString(),
            errorMessage: null
          })
        );
      });
      updater.on("download-progress", (progress) => {
        const rawPercent = typeof progress?.percent === "number" ? progress.percent : 0;
        const clampedPercent = Math.max(0, Math.min(100, Math.round(rawPercent)));
        emit(
          transitionUpdateStatus(status, {
            state: "downloading",
            downloadPercent: clampedPercent,
            bytesPerSecond: Math.max(0, Math.round(progress?.bytesPerSecond ?? 0)),
            transferredBytes: Math.max(0, Math.round(progress?.transferred ?? 0)),
            totalBytes: Math.max(0, Math.round(progress?.total ?? 0)),
            errorMessage: null
          })
        );
      });
      updater.on("update-downloaded", (info) => {
        downloadInFlight = false;
        const version = typeof info?.version === "string" && info.version.trim() ? info.version.trim() : status.availableVersion;
        emit(
          transitionUpdateStatus(status, {
            state: "downloaded",
            availableVersion: version,
            downloadPercent: 100,
            dismissedVersion: null,
            errorMessage: null
          })
        );
        options.onNotifyUser?.(
          version ? `AUDIO v${version} is ready` : "AUDIO update is ready",
          "Restart AUDIO whenever you are ready to finish installing."
        );
      });
      updater.on("error", (error) => {
        checkInFlight = false;
        downloadInFlight = false;
        emit(
          transitionUpdateStatus(status, {
            state: "error",
            lastCheckedAt: (/* @__PURE__ */ new Date()).toISOString(),
            errorMessage: formatUpdaterError(error)
          })
        );
      });
    }
    return updater;
  }
  async function checkForUpdates(checkOptions = {}) {
    if (!supported) {
      return {
        ok: false,
        status: { ...status },
        error: status.unsupportedReason ?? "Updates are unavailable in this environment."
      };
    }
    if (checkInFlight || downloadInFlight || status.state === "downloaded") {
      return { ok: true, status: { ...status } };
    }
    const activeUpdater = ensureUpdater();
    if (!activeUpdater) {
      return { ok: false, status: { ...status }, error: "Updater could not be initialized." };
    }
    lastCheckWasManual = Boolean(checkOptions.manual);
    checkInFlight = true;
    emit(
      transitionUpdateStatus(status, {
        state: "checking",
        errorMessage: null
      })
    );
    try {
      await activeUpdater.checkForUpdates();
      return { ok: status.state !== "error", status: { ...status } };
    } catch (error) {
      const message = formatUpdaterError(error);
      emit(
        transitionUpdateStatus(status, {
          state: "error",
          lastCheckedAt: (/* @__PURE__ */ new Date()).toISOString(),
          errorMessage: message
        })
      );
      return { ok: false, status: { ...status }, error: message };
    } finally {
      checkInFlight = false;
    }
  }
  async function downloadUpdate() {
    if (!supported) {
      return {
        ok: false,
        status: { ...status },
        error: status.unsupportedReason ?? "Updates are unavailable in this environment."
      };
    }
    if (!status.availableVersion) {
      return {
        ok: false,
        status: { ...status },
        error: "No newer update is currently available to download."
      };
    }
    if (downloadInFlight || status.state === "downloaded") {
      return { ok: true, status: { ...status } };
    }
    const activeUpdater = ensureUpdater();
    if (!activeUpdater) {
      return { ok: false, status: { ...status }, error: "Updater could not be initialized." };
    }
    downloadInFlight = true;
    emit(
      transitionUpdateStatus(status, {
        state: "downloading",
        downloadPercent: 0,
        errorMessage: null
      })
    );
    try {
      await activeUpdater.downloadUpdate();
      return { ok: true, status: { ...status } };
    } catch (error) {
      downloadInFlight = false;
      const message = formatUpdaterError(error);
      emit(
        transitionUpdateStatus(status, {
          state: "error",
          errorMessage: message
        })
      );
      return { ok: false, status: { ...status }, error: message };
    }
  }
  function dismissUpdate() {
    if (!status.availableVersion) {
      return { ok: true, status: { ...status } };
    }
    emit(
      transitionUpdateStatus(status, {
        dismissedVersion: status.availableVersion
      })
    );
    return { ok: true, status: { ...status } };
  }
  async function quitAndInstall() {
    if (!supported || status.state !== "downloaded") {
      return {
        ok: false,
        status: { ...status },
        error: "Download an update before restarting to install it."
      };
    }
    const activeUpdater = ensureUpdater();
    if (!activeUpdater) {
      return { ok: false, status: { ...status }, error: "Updater could not be initialized." };
    }
    try {
      await options.onBeforeInstall?.();
      activeUpdater.quitAndInstall(false, true);
      return { ok: true, status: { ...status } };
    } catch (error) {
      const message = formatUpdaterError(error);
      emit(
        transitionUpdateStatus(status, {
          state: "error",
          errorMessage: message
        })
      );
      return { ok: false, status: { ...status }, error: message };
    }
  }
  function startScheduling() {
    if (!supported || initialTimer || periodicTimer) {
      return;
    }
    const initialDelay = options.initialDelayMs ?? UPDATE_CHECK_INITIAL_DELAY_MS;
    const interval = options.intervalMs ?? UPDATE_CHECK_INTERVAL_MS;
    initialTimer = setTimeout(() => {
      initialTimer = null;
      void checkForUpdates({ manual: false });
    }, initialDelay);
    periodicTimer = setInterval(() => {
      void checkForUpdates({ manual: false });
    }, interval);
  }
  function dispose() {
    if (initialTimer) {
      clearTimeout(initialTimer);
      initialTimer = null;
    }
    if (periodicTimer) {
      clearInterval(periodicTimer);
      periodicTimer = null;
    }
  }
  return {
    getStatus: () => ({ ...status }),
    startScheduling,
    checkForUpdates,
    downloadUpdate,
    dismissUpdate,
    quitAndInstall,
    dispose
  };
}

// electron/main.ts
var APP_USER_MODEL_ID = "com.audio.desktop";
var STATE_FILENAME = "desktop-state.json";
var VAULT_FILENAME = "credentials.vault.json";
var START_HIDDEN_FLAG = "--hidden";
var mainWindow = null;
var tray = null;
var runningServer = null;
var credentialVault = null;
var updateController = null;
var persistedState = createDefaultPersistedState();
var currentMode = "compact";
var isQuitting = false;
var isShuttingDownServer = false;
var isApplyingModeBounds = false;
var stateSaveTimer = null;
var allowedOrigins = [];
var shortcutStatus = {
  accelerator: DEFAULT_GLOBAL_SHORTCUT,
  displayLabel: formatAcceleratorForWindows(DEFAULT_GLOBAL_SHORTCUT),
  registered: false,
  error: null
};
function getStateFilePath() {
  return import_node_path2.default.join(import_electron.app.getPath("userData"), STATE_FILENAME);
}
function getVaultFilePath() {
  return import_node_path2.default.join(import_electron.app.getPath("userData"), VAULT_FILENAME);
}
function getAssetPath(filename) {
  const packagedCandidate = import_node_path2.default.join(process.resourcesPath, "electron-assets", filename);
  if (import_electron.app.isPackaged && import_node_fs2.default.existsSync(packagedCandidate)) {
    return packagedCandidate;
  }
  return import_node_path2.default.resolve(__dirname, "..", "electron", "assets", filename);
}
function loadPersistedState() {
  try {
    const filePath = getStateFilePath();
    if (!import_node_fs2.default.existsSync(filePath)) {
      return createDefaultPersistedState();
    }
    const raw = JSON.parse(import_node_fs2.default.readFileSync(filePath, "utf-8"));
    return sanitizePersistedState(raw);
  } catch {
    return createDefaultPersistedState();
  }
}
function flushPersistedState() {
  if (stateSaveTimer) {
    clearTimeout(stateSaveTimer);
    stateSaveTimer = null;
  }
  let tmpPath = null;
  try {
    const filePath = getStateFilePath();
    import_node_fs2.default.mkdirSync(import_node_path2.default.dirname(filePath), { recursive: true });
    tmpPath = `${filePath}.${process.pid}.tmp`;
    import_node_fs2.default.writeFileSync(tmpPath, JSON.stringify(persistedState, null, 2), {
      encoding: "utf-8",
      mode: 384
    });
    import_node_fs2.default.renameSync(tmpPath, filePath);
  } catch {
    if (tmpPath) {
      try {
        if (import_node_fs2.default.existsSync(tmpPath)) {
          import_node_fs2.default.unlinkSync(tmpPath);
        }
      } catch {
      }
    }
  }
}
function schedulePersistedStateSave() {
  if (stateSaveTimer) {
    clearTimeout(stateSaveTimer);
  }
  stateSaveTimer = setTimeout(() => {
    flushPersistedState();
  }, 250);
}
function isStartupSupported() {
  return process.platform === "win32" || process.platform === "darwin";
}
function applyLoginItemSetting(enabled) {
  if (!isStartupSupported()) {
    return false;
  }
  try {
    import_electron.app.setLoginItemSettings({
      openAtLogin: enabled,
      path: process.execPath,
      args: [START_HIDDEN_FLAG]
    });
    return true;
  } catch {
    return false;
  }
}
function getStatusSnapshot() {
  const isVisible = mainWindow ? mainWindow.isVisible() && !mainWindow.isMinimized() : false;
  const isFocused = mainWindow ? mainWindow.isFocused() : false;
  const currentVersion = import_electron.app.getVersion();
  const updateStatus = updateController?.getStatus() ?? createInitialUpdateStatus({
    currentVersion,
    supported: false,
    unsupportedReason: "Automatic updates are active in installed Windows builds."
  });
  return {
    isDesktop: true,
    platform: process.platform,
    appVersion: currentVersion,
    mode: currentMode,
    isFocused,
    isVisible,
    settings: { ...persistedState.settings },
    shortcutStatus: { ...shortcutStatus },
    credentialStorageMode: credentialVault?.getStorageMode() ?? "session-memory",
    notificationsSupported: import_electron.Notification.isSupported(),
    startupSupported: isStartupSupported(),
    updateStatus
  };
}
function sendToRenderer(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (payload === void 0) {
    mainWindow.webContents.send(channel);
  } else {
    mainWindow.webContents.send(channel, payload);
  }
}
function broadcastVisibilityState() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  sendToRenderer(IPC_CHANNELS.EVENT_VISIBILITY_CHANGED, {
    isVisible: mainWindow.isVisible() && !mainWindow.isMinimized(),
    isFocused: mainWindow.isFocused()
  });
}
function captureCurrentBounds() {
  if (!mainWindow || mainWindow.isDestroyed() || isApplyingModeBounds) {
    return;
  }
  if (mainWindow.isMinimized() || mainWindow.isMaximized()) {
    return;
  }
  const bounds = mainWindow.getBounds();
  persistedState.bounds[currentMode] = {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height
  };
  schedulePersistedStateSave();
}
function getWorkAreas() {
  const primary = import_electron.screen.getPrimaryDisplay().workArea;
  const displays = import_electron.screen.getAllDisplays().map((display) => display.workArea);
  return { primary, displays };
}
function applyWindowMode(nextMode, options = {}) {
  const { notifyRenderer = false, showWindow = false } = options;
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (nextMode !== currentMode) {
      captureCurrentBounds();
    }
    const spec = MODE_WINDOW_SPECS[nextMode];
    const { primary, displays } = getWorkAreas();
    const targetBounds = resolveRestorableBounds(
      persistedState.bounds[nextMode],
      nextMode,
      displays,
      primary
    );
    isApplyingModeBounds = true;
    try {
      mainWindow.setResizable(spec.resizable);
      mainWindow.setMinimumSize(spec.minWidth, spec.minHeight);
      mainWindow.setBounds(targetBounds, false);
      mainWindow.setAlwaysOnTop(persistedState.settings.alwaysOnTop, "floating");
      mainWindow.setSkipTaskbar(
        nextMode === "expanded" ? false : !persistedState.settings.showInTaskbarWhenCompact
      );
    } finally {
      isApplyingModeBounds = false;
    }
    if (showWindow) {
      showAndFocusAssistant();
    }
  }
  currentMode = nextMode;
  persistedState.lastMode = nextMode;
  schedulePersistedStateSave();
  refreshTrayMenu();
  if (notifyRenderer) {
    sendToRenderer(IPC_CHANNELS.EVENT_MODE_CHANGED, nextMode);
  }
  broadcastVisibilityState();
}
function showAndFocusAssistant() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.setAlwaysOnTop(persistedState.settings.alwaysOnTop, "floating");
  mainWindow.focus();
  sendToRenderer(IPC_CHANNELS.EVENT_FOCUS_INPUT);
  broadcastVisibilityState();
}
function hideAssistantToTray() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  captureCurrentBounds();
  mainWindow.hide();
  broadcastVisibilityState();
}
function toggleAssistantVisibility() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isVisible() && mainWindow.isFocused() && !mainWindow.isMinimized()) {
    hideAssistantToTray();
    return;
  }
  showAndFocusAssistant();
}
function registerConfiguredShortcut(rawAccelerator) {
  const validation = validateAndNormalizeShortcut(rawAccelerator);
  if (!validation.valid) {
    return {
      accelerator: persistedState.settings.globalShortcut,
      displayLabel: formatAcceleratorForWindows(persistedState.settings.globalShortcut),
      registered: import_electron.globalShortcut.isRegistered(persistedState.settings.globalShortcut),
      error: validation.error ?? "Invalid shortcut."
    };
  }
  const previous = persistedState.settings.globalShortcut;
  const hadPrevious = import_electron.globalShortcut.isRegistered(previous);
  if (previous !== validation.accelerator && hadPrevious) {
    import_electron.globalShortcut.unregister(previous);
  } else if (import_electron.globalShortcut.isRegistered(validation.accelerator)) {
    import_electron.globalShortcut.unregister(validation.accelerator);
  }
  let registered = false;
  try {
    registered = import_electron.globalShortcut.register(validation.accelerator, () => {
      toggleAssistantVisibility();
    });
  } catch {
    registered = false;
  }
  if (!registered) {
    if (previous !== validation.accelerator && hadPrevious) {
      try {
        import_electron.globalShortcut.register(previous, () => {
          toggleAssistantVisibility();
        });
      } catch {
      }
    }
    return {
      accelerator: validation.accelerator,
      displayLabel: validation.displayLabel,
      registered: false,
      error: `${validation.displayLabel} is currently in use by another application or unavailable.`
    };
  }
  return {
    accelerator: validation.accelerator,
    displayLabel: validation.displayLabel,
    registered: true,
    error: null
  };
}
function refreshTrayMenu() {
  if (!tray) {
    return;
  }
  const isExpanded = currentMode === "expanded";
  const menu = import_electron.Menu.buildFromTemplate([
    {
      label: "Open AUDIO",
      click: () => {
        showAndFocusAssistant();
      }
    },
    {
      label: isExpanded ? "Switch to Compact Mode" : "Switch to Expanded Mode",
      click: () => {
        applyWindowMode(isExpanded ? "compact" : "expanded", {
          notifyRenderer: true,
          showWindow: true
        });
      }
    },
    {
      type: "separator"
    },
    {
      label: "Always on Top",
      type: "checkbox",
      checked: persistedState.settings.alwaysOnTop,
      click: (menuItem) => {
        applySettingsUpdate({ alwaysOnTop: menuItem.checked });
      }
    },
    {
      label: "Check for Updates",
      enabled: Boolean(updateController?.getStatus().supported),
      click: () => {
        showAndFocusAssistant();
        void updateController?.checkForUpdates({ manual: true });
      }
    },
    {
      type: "separator"
    },
    {
      label: "Quit AUDIO",
      click: () => {
        isQuitting = true;
        import_electron.app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(`AUDIO \u2014 ${shortcutStatus.displayLabel}`);
}
function createSystemTray() {
  if (tray) {
    return;
  }
  const trayIconPath = getAssetPath("tray.png");
  const icon = import_node_fs2.default.existsSync(trayIconPath) ? import_electron.nativeImage.createFromPath(trayIconPath) : import_electron.nativeImage.createEmpty();
  tray = new import_electron.Tray(icon);
  tray.setToolTip(`AUDIO \u2014 ${shortcutStatus.displayLabel}`);
  tray.on("click", () => {
    toggleAssistantVisibility();
  });
  tray.on("double-click", () => {
    showAndFocusAssistant();
  });
  refreshTrayMenu();
}
function applySettingsUpdate(patch) {
  const nextSettings = {
    ...persistedState.settings,
    ...patch
  };
  if (patch.globalShortcut !== void 0) {
    const nextStatus = registerConfiguredShortcut(patch.globalShortcut);
    if (!nextStatus.registered) {
      shortcutStatus = {
        accelerator: persistedState.settings.globalShortcut,
        displayLabel: formatAcceleratorForWindows(persistedState.settings.globalShortcut),
        registered: import_electron.globalShortcut.isRegistered(persistedState.settings.globalShortcut),
        error: nextStatus.error
      };
      sendToRenderer(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, getStatusSnapshot());
      return {
        ok: false,
        settings: { ...persistedState.settings },
        shortcutStatus: { ...shortcutStatus },
        error: nextStatus.error ?? "Could not register that shortcut."
      };
    }
    shortcutStatus = nextStatus;
    nextSettings.globalShortcut = nextStatus.accelerator;
  }
  if (patch.alwaysOnTop !== void 0 && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(patch.alwaysOnTop, "floating");
  }
  if (patch.showInTaskbarWhenCompact !== void 0 && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setSkipTaskbar(
      currentMode === "expanded" ? false : !patch.showInTaskbarWhenCompact
    );
  }
  if (patch.launchOnStartup !== void 0 && isStartupSupported()) {
    applyLoginItemSetting(patch.launchOnStartup);
  }
  persistedState.settings = nextSettings;
  schedulePersistedStateSave();
  refreshTrayMenu();
  const snapshot = getStatusSnapshot();
  sendToRenderer(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, snapshot);
  return {
    ok: true,
    settings: snapshot.settings,
    shortcutStatus: snapshot.shortcutStatus
  };
}
function assertTrustedIpcSender(event) {
  const senderUrl = event.senderFrame?.url ?? event.sender.getURL();
  if (!isTrustedSenderUrl(senderUrl, allowedOrigins)) {
    throw new Error("Blocked IPC call from untrusted origin.");
  }
}
function registerIpcHandlers() {
  import_electron.ipcMain.handle(IPC_CHANNELS.GET_STATE, (event) => {
    assertTrustedIpcSender(event);
    return getStatusSnapshot();
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.SET_MODE, (event, rawMode) => {
    assertTrustedIpcSender(event);
    const validated = validateModePayload(rawMode);
    if (!validated.ok) {
      return { ok: false, mode: currentMode, error: validated.error };
    }
    applyWindowMode(validated.value, { notifyRenderer: false });
    return { ok: true, mode: currentMode };
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.UPDATE_SETTINGS, (event, rawPatch) => {
    assertTrustedIpcSender(event);
    const validated = validateSettingsPatchPayload(rawPatch);
    if (!validated.ok) {
      return {
        ok: false,
        settings: { ...persistedState.settings },
        shortcutStatus: { ...shortcutStatus },
        error: validated.error
      };
    }
    return applySettingsUpdate(validated.value);
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.WINDOW_HIDE, (event) => {
    assertTrustedIpcSender(event);
    hideAssistantToTray();
    return { ok: true };
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE_TO_TRAY, (event) => {
    assertTrustedIpcSender(event);
    hideAssistantToTray();
    return { ok: true };
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, (event) => {
    assertTrustedIpcSender(event);
    if (persistedState.settings.minimizeToTrayOnClose) {
      hideAssistantToTray();
    } else {
      isQuitting = true;
      import_electron.app.quit();
    }
    return { ok: true };
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.SHOW_NOTIFICATION, (event, rawPayload) => {
    assertTrustedIpcSender(event);
    if (!persistedState.settings.notificationsEnabled || !import_electron.Notification.isSupported()) {
      return { ok: false, error: "Notifications are disabled or unsupported." };
    }
    const validated = validateNotificationPayload(rawPayload);
    if (!validated.ok) {
      return { ok: false, error: validated.error };
    }
    const iconPath = getAssetPath("icon.png");
    const notification = new import_electron.Notification({
      title: validated.value.title,
      body: validated.value.body,
      icon: import_node_fs2.default.existsSync(iconPath) ? iconPath : void 0,
      silent: false
    });
    notification.on("click", () => {
      showAndFocusAssistant();
    });
    notification.show();
    return { ok: true };
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.QUIT_APP, (event) => {
    assertTrustedIpcSender(event);
    isQuitting = true;
    import_electron.app.quit();
    return { ok: true };
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.GET_UPDATE_STATE, (event) => {
    assertTrustedIpcSender(event);
    return updateController?.getStatus() ?? createInitialUpdateStatus({
      currentVersion: import_electron.app.getVersion(),
      supported: false
    });
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.CHECK_FOR_UPDATES, async (event) => {
    assertTrustedIpcSender(event);
    if (!updateController) {
      const fallback = createInitialUpdateStatus({
        currentVersion: import_electron.app.getVersion(),
        supported: false
      });
      return { ok: false, status: fallback, error: fallback.unsupportedReason ?? void 0 };
    }
    return updateController.checkForUpdates({ manual: true });
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.DOWNLOAD_UPDATE, async (event) => {
    assertTrustedIpcSender(event);
    if (!updateController) {
      const fallback = createInitialUpdateStatus({
        currentVersion: import_electron.app.getVersion(),
        supported: false
      });
      return { ok: false, status: fallback, error: fallback.unsupportedReason ?? void 0 };
    }
    return updateController.downloadUpdate();
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.INSTALL_UPDATE, async (event) => {
    assertTrustedIpcSender(event);
    if (!updateController) {
      const fallback = createInitialUpdateStatus({
        currentVersion: import_electron.app.getVersion(),
        supported: false
      });
      return { ok: false, status: fallback, error: fallback.unsupportedReason ?? void 0 };
    }
    return updateController.quitAndInstall();
  });
  import_electron.ipcMain.handle(IPC_CHANNELS.DISMISS_UPDATE, (event) => {
    assertTrustedIpcSender(event);
    if (!updateController) {
      const fallback = createInitialUpdateStatus({
        currentVersion: import_electron.app.getVersion(),
        supported: false
      });
      return { ok: true, status: fallback };
    }
    return updateController.dismissUpdate();
  });
}
function setupAutoUpdater() {
  updateController = createDesktopUpdateController({
    currentVersion: import_electron.app.getVersion(),
    isPackaged: import_electron.app.isPackaged,
    platform: process.platform,
    loadAutoUpdater: () => {
      const mod = require("electron-updater");
      return mod.autoUpdater;
    },
    onStatusChange: (snapshot) => {
      sendToRenderer(IPC_CHANNELS.EVENT_UPDATE_CHANGED, snapshot);
    },
    onNotifyUser: (title, body) => {
      if (!persistedState.settings.notificationsEnabled || !import_electron.Notification.isSupported()) {
        return;
      }
      const iconPath = getAssetPath("icon.png");
      const notification = new import_electron.Notification({
        title,
        body,
        icon: import_node_fs2.default.existsSync(iconPath) ? iconPath : void 0,
        silent: false
      });
      notification.on("click", () => {
        showAndFocusAssistant();
      });
      notification.show();
    },
    onBeforeInstall: async () => {
      isQuitting = true;
      updateController?.dispose();
      captureCurrentBounds();
      flushPersistedState();
      import_electron.globalShortcut.unregisterAll();
      if (tray) {
        tray.destroy();
        tray = null;
      }
      if (runningServer) {
        const serverToClose = runningServer;
        runningServer = null;
        isShuttingDownServer = true;
        await serverToClose.close();
      }
    }
  });
}
function setupCredentialVault() {
  credentialVault = createDesktopCredentialVault({
    vaultFilePath: getVaultFilePath(),
    encryption: {
      isAvailable: () => import_electron.safeStorage.isEncryptionAvailable(),
      encrypt: (plaintext) => import_electron.safeStorage.encryptString(plaintext),
      decrypt: (ciphertext) => import_electron.safeStorage.decryptString(ciphertext)
    }
  });
  registerCredentialPersistence({
    saveKey: (providerId, apiKey) => {
      credentialVault?.setKey(providerId, apiKey);
    },
    deleteKey: (providerId) => {
      credentialVault?.deleteKey(providerId);
    }
  });
  const storedKeys = credentialVault.loadAll();
  for (const [providerId, apiKey] of Object.entries(storedKeys)) {
    if (apiKey) {
      setRuntimeProviderKey(providerId, apiKey, {
        skipPersistence: true
      });
    }
  }
}
function configureSessionSecurity() {
  import_electron.session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const candidate = requestingOrigin || webContents?.getURL();
    const isTrusted = isTrustedSenderUrl(candidate, allowedOrigins);
    return isTrusted && permission === "media";
  });
  import_electron.session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const requestingUrl = webContents.getURL();
    const isTrusted = isTrustedSenderUrl(requestingUrl, allowedOrigins);
    if (isTrusted && permission === "media") {
      callback(true);
      return;
    }
    callback(false);
  });
}
async function waitForBackendHealth(baseUrl, timeoutMs = 8e3) {
  const healthUrl = `${baseUrl}/api/health`;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(healthUrl);
      if (response.ok) {
        const data = await response.json();
        if (data.ok === true) {
          return;
        }
      }
    } catch {
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("AUDIO local backend did not respond to readiness check in time.");
}
function createMainWindow(rendererUrl, startHidden) {
  const initialMode = persistedState.lastMode;
  currentMode = initialMode;
  const spec = MODE_WINDOW_SPECS[initialMode];
  const { primary, displays } = getWorkAreas();
  const bounds = resolveRestorableBounds(
    persistedState.bounds[initialMode],
    initialMode,
    displays,
    primary
  );
  const iconPath = getAssetPath("icon.png");
  const win = new import_electron.BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: spec.minWidth,
    minHeight: spec.minHeight,
    resizable: spec.resizable,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    alwaysOnTop: persistedState.settings.alwaysOnTop,
    skipTaskbar: initialMode === "expanded" ? false : !persistedState.settings.showInTaskbarWhenCompact,
    show: false,
    title: "AUDIO",
    icon: import_node_fs2.default.existsSync(iconPath) ? iconPath : void 0,
    webPreferences: {
      preload: import_node_path2.default.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: true
    }
  });
  win.setAlwaysOnTop(persistedState.settings.alwaysOnTop, "floating");
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, targetUrl) => {
    if (!isTrustedSenderUrl(targetUrl, allowedOrigins)) {
      event.preventDefault();
    }
  });
  win.webContents.on("will-redirect", (event, targetUrl) => {
    if (!isTrustedSenderUrl(targetUrl, allowedOrigins)) {
      event.preventDefault();
    }
  });
  win.webContents.on("render-process-gone", (_event, details) => {
    if (isQuitting || details.reason === "clean-exit") {
      return;
    }
    void import_electron.dialog.showMessageBox(win, {
      type: "error",
      title: "AUDIO stopped unexpectedly",
      message: "The AUDIO interface encountered an unexpected error.",
      detail: `Reason: ${details.reason}`,
      buttons: ["Reload AUDIO", "Quit"],
      defaultId: 0,
      cancelId: 1
    }).then(({ response }) => {
      if (response === 0 && !win.isDestroyed()) {
        void win.loadURL(rendererUrl);
      } else {
        isQuitting = true;
        import_electron.app.quit();
      }
    });
  });
  win.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || isQuitting || errorCode === -3) {
      return;
    }
    console.error(`AUDIO failed to load ${validatedURL}: ${errorDescription} (${errorCode})`);
  });
  win.on("unresponsive", () => {
    if (isQuitting) {
      return;
    }
    void import_electron.dialog.showMessageBox(win, {
      type: "warning",
      title: "AUDIO is not responding",
      message: "The AUDIO window stopped responding. Wait or reload the interface?",
      buttons: ["Wait", "Reload AUDIO"],
      defaultId: 0,
      cancelId: 0
    }).then(({ response }) => {
      if (response === 1 && !win.isDestroyed()) {
        win.webContents.reloadIgnoringCache();
      }
    });
  });
  win.on("move", () => captureCurrentBounds());
  win.on("resize", () => captureCurrentBounds());
  win.on("focus", () => broadcastVisibilityState());
  win.on("blur", () => broadcastVisibilityState());
  win.on("show", () => broadcastVisibilityState());
  win.on("hide", () => broadcastVisibilityState());
  win.on("close", (event) => {
    captureCurrentBounds();
    if (!isQuitting && persistedState.settings.minimizeToTrayOnClose) {
      event.preventDefault();
      hideAssistantToTray();
    }
  });
  win.on("closed", () => {
    mainWindow = null;
  });
  win.once("ready-to-show", () => {
    if (!startHidden) {
      win.show();
      win.focus();
    }
    broadcastVisibilityState();
  });
  void win.loadURL(rendererUrl);
  return win;
}
async function bootstrap() {
  import_electron.app.setAppUserModelId(APP_USER_MODEL_ID);
  persistedState = loadPersistedState();
  const isDev = !import_electron.app.isPackaged && process.env.NODE_ENV === "development";
  const startHidden = process.argv.includes(START_HIDDEN_FLAG);
  setupCredentialVault();
  const distDir = import_node_path2.default.resolve(__dirname, "..", "dist");
  const devUrl = process.env.ELECTRON_RENDERER_URL?.trim();
  if (isDev && devUrl) {
    const parsedDevUrl = new URL(devUrl);
    if (parsedDevUrl.protocol !== "http:" || parsedDevUrl.hostname !== "localhost" && parsedDevUrl.hostname !== "127.0.0.1") {
      throw new Error("ELECTRON_RENDERER_URL must point to a local loopback server.");
    }
    allowedOrigins = [parsedDevUrl.origin];
    const startEmbeddedApi = process.env.AUDIO_START_EMBEDDED_SERVER === "1";
    if (startEmbeddedApi) {
      runningServer = await startAudioServer({
        host: "127.0.0.1",
        port: 0,
        isProduction: false,
        restrictToLoopback: true
      });
      await waitForBackendHealth(`http://127.0.0.1:${runningServer.port}`);
    }
  } else {
    runningServer = await startAudioServer({
      host: "127.0.0.1",
      port: 0,
      isProduction: true,
      staticDir: distDir,
      restrictToLoopback: true,
      requireStaticDir: true
    });
    const localUrl = `http://127.0.0.1:${runningServer.port}`;
    await waitForBackendHealth(localUrl);
    allowedOrigins = [localUrl];
  }
  const rendererUrl = isDev && devUrl ? devUrl : `http://127.0.0.1:${runningServer?.port}`;
  configureSessionSecurity();
  setupAutoUpdater();
  registerIpcHandlers();
  shortcutStatus = registerConfiguredShortcut(persistedState.settings.globalShortcut);
  createSystemTray();
  mainWindow = createMainWindow(rendererUrl, startHidden);
  updateController?.startScheduling();
  import_electron.app.on("activate", () => {
    showAndFocusAssistant();
  });
}
var singleInstanceLock = import_electron.app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  import_electron.app.quit();
} else {
  import_electron.app.on("second-instance", () => {
    showAndFocusAssistant();
  });
  import_electron.app.on("window-all-closed", () => {
    if (!persistedState.settings.minimizeToTrayOnClose || isQuitting) {
      import_electron.app.quit();
    }
  });
  import_electron.app.on("before-quit", () => {
    isQuitting = true;
    updateController?.dispose();
    captureCurrentBounds();
    flushPersistedState();
  });
  import_electron.app.on("will-quit", (event) => {
    updateController?.dispose();
    import_electron.globalShortcut.unregisterAll();
    if (tray) {
      tray.destroy();
      tray = null;
    }
    if (runningServer && !isShuttingDownServer) {
      event.preventDefault();
      isShuttingDownServer = true;
      const serverToClose = runningServer;
      runningServer = null;
      void serverToClose.close().finally(() => {
        import_electron.app.quit();
      });
    }
  });
  void import_electron.app.whenReady().then(bootstrap).catch((error) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Failed to launch AUDIO desktop shell:", message);
    import_electron.dialog.showErrorBox(
      "AUDIO could not start",
      `The desktop application failed to initialize its local backend.

${message}`
    );
    import_electron.app.quit();
  });
}
//# sourceMappingURL=main.cjs.map
