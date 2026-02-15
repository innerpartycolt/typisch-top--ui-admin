#!/usr/bin/env node
"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const OUT_DIR = path.resolve(process.cwd(), "out");
const STATIC_DIR = path.join(OUT_DIR, "_next", "static");

const DEFAULT_AWS_REGION = "eu-central-1";
const DEFAULT_CONFIG_PATH = path.resolve(process.cwd(), "deploy.config.js");

let baseEnv = { ...process.env, AWS_PAGER: "" };

function run(cmd, args, opts = {}) {
  const printable = [cmd, ...args]
    .map((a) => (/\s/.test(a) ? JSON.stringify(a) : a))
    .join(" ");
  console.error(`$ ${printable}`);

  const { env, ...restOpts } = opts;
  const res = spawnSync(cmd, args, {
    stdio: "inherit",
    env: { ...baseEnv, ...(env || {}) },
    ...restOpts,
  });

  if (res.status !== 0) process.exit(res.status ?? 1);
}

function cleanEmptyAwsEnv(env) {
  const ak = String(env.AWS_ACCESS_KEY_ID || "").trim();
  const sk = String(env.AWS_SECRET_ACCESS_KEY || "").trim();

  // Empty env credentials are worse than missing credentials: they override profiles/config.
  const hasAnyKey =
    Object.prototype.hasOwnProperty.call(env, "AWS_ACCESS_KEY_ID") ||
    Object.prototype.hasOwnProperty.call(env, "AWS_SECRET_ACCESS_KEY");

  if (hasAnyKey && (!ak || !sk)) {
    delete env.AWS_ACCESS_KEY_ID;
    delete env.AWS_SECRET_ACCESS_KEY;
    delete env.AWS_SESSION_TOKEN;
    delete env.AWS_SECURITY_TOKEN;
    console.error(
      "Warning: Removed empty AWS_* credential env vars so AWS CLI can use your profile/config.",
    );
  }

  if (String(env.AWS_SESSION_TOKEN || "").trim() === "") delete env.AWS_SESSION_TOKEN;
  if (String(env.AWS_SECURITY_TOKEN || "").trim() === "") delete env.AWS_SECURITY_TOKEN;
}

function loadDeployConfig() {
  const cfgPath = path.resolve(process.env.DEPLOY_CONFIG || DEFAULT_CONFIG_PATH);
  if (!fs.existsSync(cfgPath)) return { path: cfgPath, cfg: null };

  const cfg = require(cfgPath);
  return { path: cfgPath, cfg };
}

function pickTarget(cfg) {
  if (!cfg || typeof cfg !== "object") return { targetName: "", target: {} };

  const targets = cfg.targets && typeof cfg.targets === "object" ? cfg.targets : null;
  if (!targets) return { targetName: "", target: cfg };

  const targetName = String(
    process.env.DEPLOY_TARGET || cfg.defaultTarget || "local",
  ).trim();

  const target = targets[targetName] || targets.local || targets.default || {};
  return { targetName, target };
}

if (!fs.existsSync(OUT_DIR) || !fs.statSync(OUT_DIR).isDirectory()) {
  console.error(
    "Missing out/ directory. Run `npm run build` first (or just run `npm run deploy`).",
  );
  process.exit(1);
}

const { path: cfgPath, cfg } = loadDeployConfig();
const { targetName, target } = pickTarget(cfg);

cleanEmptyAwsEnv(baseEnv);

const cfgProfile = String(target.awsProfile || target.profile || "").trim();
const cfgRegion = String(target.awsRegion || target.region || "").trim();

let profile = String(baseEnv.AWS_PROFILE || baseEnv.AWS_DEFAULT_PROFILE || "").trim();
if (!profile && cfgProfile) profile = cfgProfile;
if (profile) baseEnv = { ...baseEnv, AWS_PROFILE: profile, AWS_DEFAULT_PROFILE: profile };

let region = String(baseEnv.AWS_REGION || baseEnv.AWS_DEFAULT_REGION || "").trim();
if (!region && cfgRegion) region = cfgRegion;
if (!region) region = DEFAULT_AWS_REGION;
baseEnv = { ...baseEnv, AWS_REGION: region, AWS_DEFAULT_REGION: region };

let bucket = String(process.env.UI_S3_BUCKET || process.env.S3_BUCKET || "").trim();
if (!bucket) bucket = String(target.s3Bucket || target.bucket || "").trim();

let distributionId = String(
  process.env.UI_CLOUDFRONT_DISTRIBUTION_ID ||
    process.env.CLOUDFRONT_DISTRIBUTION_ID ||
    "",
).trim();
if (!distributionId) {
  distributionId = String(
    target.cloudfrontDistributionId || target.distributionId || "",
  ).trim();
}

if (!bucket) {
  console.error(
    "UI bucket not configured. Set UI_S3_BUCKET or define s3Bucket in deploy.config.js.",
  );
  if (!cfg) console.error(`Missing config: ${cfgPath}`);
  process.exit(1);
}

console.error(`AWS region: ${region}`);
if (profile) console.error(`AWS profile: ${profile}`);
if (cfg) console.error(`Deploy config: ${cfgPath}`);
if (targetName) console.error(`Deploy target: ${targetName}`);

const s3 = `s3://${bucket}`;
console.error(`S3: ${s3}`);
if (distributionId) console.error(`CloudFront distribution: ${distributionId}`);

if (fs.existsSync(STATIC_DIR) && fs.statSync(STATIC_DIR).isDirectory()) {
  run("aws", [
    "s3",
    "sync",
    STATIC_DIR,
    `${s3}/_next/static`,
    "--delete",
    "--cache-control",
    "public,max-age=31536000,immutable",
  ]);
}

run("aws", [
  "s3",
  "sync",
  OUT_DIR,
  s3,
  "--delete",
  "--exclude",
  "_next/static/*",
  "--cache-control",
  "max-age=0,no-cache,no-store,must-revalidate",
]);

if (distributionId) {
  run("aws", [
    "cloudfront",
    "create-invalidation",
    "--distribution-id",
    distributionId,
    "--paths",
    "/*",
  ]);
} else {
  console.error("No CloudFront distribution id; skipping invalidation.");
}
