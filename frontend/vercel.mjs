const productionDomain = 'assetflow-rose-theta.vercel.app';

export const config = {
  framework: 'vite',
  redirects: process.env.VERCEL_ENV === 'production' ? [{
    source: '/:path*',
    has: [{ type: 'host', value: 'assetflow(?:-[a-z0-9]{9}|-git-main)?-drsotos\\.vercel\\.app' }],
    destination: `https://${productionDomain}/:path*`,
    permanent: false,
  }] : [],
  rewrites: [{ source: '/(.*)', destination: '/index.html' }],
};
