// Deployment targets for `npm run deploy`.
// Intentionally does not depend on the Terraform repo at deploy-time.

module.exports = {
  defaultTarget: "local",
  targets: {
    local: {
      s3Bucket: "typischtop-local-ui-admin",
      cloudfrontDistributionId: "E1T6CGCK2TO9D1",
      awsRegion: "eu-central-1",
      awsProfile: "percival",
    },
    prod: {
      s3Bucket: "typischtop-prod-ui-admin",
      cloudfrontDistributionId: "E2O08TT9JWU3Y3",
      awsRegion: "eu-central-1",
      awsProfile: "percival",
    },
  },
};
