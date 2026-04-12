This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

API target in local dev:

- Default and intended setup:
  the localhost UI talks to the deployed `local` AWS API at
  `https://api-local.typisch.top`
- You do not need `.env.local` for normal local frontend development against the
  AWS `local` environment
- Use `.env.local` only if you want to override the backend target explicitly
- Example explicit override back to the AWS `local` environment:

```bash
NEXT_PUBLIC_API_ORIGIN=https://api-local.typisch.top
```

- If you ever run a truly local backend later, then set it to that local origin
  instead, for example:

```bash
NEXT_PUBLIC_API_ORIGIN=http://localhost:3001
```

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


## Deploy (S3)

Deploys a static export to an S3 bucket and optionally invalidates a CloudFront distribution.

Config (no Terraform dependency at deploy time):
- `deploy.config.js` (default)
- Optional env overrides: `UI_S3_BUCKET`, `UI_CLOUDFRONT_DISTRIBUTION_ID`, `AWS_PROFILE`, `AWS_REGION`, `DEPLOY_TARGET`

Commands:
```bash
npm run deploy
```
