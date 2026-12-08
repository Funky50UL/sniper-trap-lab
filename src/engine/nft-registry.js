export const NFT_CLASSES = Object.freeze(["PASSPORT", "TEAM", "COMMUNITY", "MODULE", "ARTIFACT"]);
export const NFT_STATUSES = Object.freeze(["SEALED", "ACTIVE", "REVOKED"]);

function requireText(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " must be a non-empty string");
  return value.trim();
}

function normalizeWallets(wallets) {
  if (!Array.isArray(wallets)) throw new TypeError("Team wallet allowlist must be an array");
  const result = wallets.map(wallet => requireText(wallet, "Team wallet"));
  if (new Set(result).size !== result.length) throw new RangeError("Team wallet entries must be unique");
  return result;
}

function normalizeTemplate(template) {
  const id = requireText(template?.id, "Template ID");
  const nftClass = requireText(template?.class, "NFT class");
  if (!NFT_CLASSES.includes(nftClass)) throw new RangeError("Unknown NFT class");
  const maxSupply = template.maxSupply ?? null;
  if (maxSupply !== null && (!Number.isInteger(maxSupply) || maxSupply < 1)) throw new RangeError("Max supply must be a positive integer or null");
  if (template.attributes !== undefined && (!template.attributes || typeof template.attributes !== "object" || Array.isArray(template.attributes))) {
    throw new TypeError("Template attributes must be an object");
  }
  return Object.freeze({
    id, name: requireText(template.name ?? id, "Template name"), class: nftClass,
    maxSupply, attributes: structuredClone(template.attributes ?? {}),
    transferable: template.transferable ?? (nftClass !== "PASSPORT" && nftClass !== "TEAM")
  });
}

export function createNftRegistry({ teamWallets = [], templates = [] } = {}) {
  if (!Array.isArray(templates)) throw new TypeError("NFT templates must be an array");
  const normalized = templates.map(normalizeTemplate);
  if (new Set(normalized.map(item => item.id)).size !== normalized.length) throw new RangeError("NFT template IDs must be unique");
  return {
    config: { teamWallets: normalizeWallets(teamWallets) },
    templates: Object.fromEntries(normalized.map(template => [template.id, template])),
    nfts: {},
    nextNftId: 1,
    auditLog: []
  };
}

export function registerNftTemplate(state, template) {
  if (!state?.templates) throw new TypeError("NFT registry state is required");
  const normalized = normalizeTemplate(template);
  if (Object.hasOwn(state.templates, normalized.id)) throw new RangeError("NFT template already exists");
  return {
    ...state,
    templates: { ...state.templates, [normalized.id]: normalized },
    auditLog: [...state.auditLog, { action: "template-registered", templateId: normalized.id, nftClass: normalized.class }]
  };
}

export function mintSealedNft(state, { templateId, ownerId, now = Date.now() } = {}) {
  if (!state?.templates || !state?.nfts) throw new TypeError("NFT registry state is required");
  const templateKey = requireText(templateId, "Template ID");
  const owner = requireText(ownerId, "Owner ID");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  const template = state.templates[templateKey];
  if (!template) throw new RangeError("Unknown NFT template");
  if (template.class === "TEAM" && !state.config.teamWallets.includes(owner)) {
    throw new RangeError("Only allowlisted team wallets may receive Team Vault NFTs");
  }
  const minted = Object.values(state.nfts).filter(nft => nft.templateId === templateKey).length;
  if (template.maxSupply !== null && minted >= template.maxSupply) throw new RangeError("NFT template max supply reached");
  const id = "nft_" + String(state.nextNftId).padStart(6, "0");
  const nft = {
    id, templateId: templateKey, name: template.name, class: template.class, ownerId: owner,
    status: "SEALED", rarity: null, attributes: structuredClone(template.attributes),
    transferable: template.transferable, createdAt: now, updatedAt: now,
    unlockedAt: null, lockId: null, provenance: [{ event: "minted-sealed", at: now }]
  };
  return {
    state: {
      ...state, nfts: { ...state.nfts, [id]: nft }, nextNftId: state.nextNftId + 1,
      auditLog: [...state.auditLog, { action: "nft-minted-sealed", nftId: id, templateId: templateKey, ownerId: owner, at: now }]
    },
    nft
  };
}

export function getNft(state, nftId) {
  if (!state?.nfts) throw new TypeError("NFT registry state is required");
  return state.nfts[nftId] ? structuredClone(state.nfts[nftId]) : null;
}

// Called by the CODE LOCK redemption flow after its checks pass.
export function activateSealedNft(state, { nftId, ownerId, lockId, now = Date.now() } = {}) {
  if (!state?.nfts) throw new TypeError("NFT registry state is required");
  const id = requireText(nftId, "NFT ID");
  const owner = requireText(ownerId, "Owner ID");
  const lock = requireText(lockId, "Lock ID");
  if (!Number.isFinite(now)) throw new TypeError("A finite simulation timestamp is required");
  const nft = state.nfts[id];
  if (!nft) throw new RangeError("Unknown NFT");
  if (nft.ownerId !== owner) throw new RangeError("Only the NFT owner may redeem its lock");
  if (nft.status !== "SEALED") throw new RangeError("NFT is not sealed or has already been unlocked");
  const updated = {
    ...nft, status: "ACTIVE", unlockedAt: now, updatedAt: now, lockId: lock,
    provenance: [...nft.provenance, { event: "code-lock-unlocked", lockId: lock, at: now }]
  };
  return {
    ...state, nfts: { ...state.nfts, [id]: updated },
    auditLog: [...state.auditLog, { action: "nft-unlocked", nftId: id, ownerId: owner, lockId: lock, at: now }]
  };
}
