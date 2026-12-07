export const productionOrigin = 'https://assetflow-rose-theta.vercel.app';
export const productionAlias = /^assetflow(?:-[a-z0-9]{9}|-git-main)?-drsotos\.vercel\.app$/;

const productionRoutes = [
  { source: '/', destination: `${productionOrigin}/` },
  { source: '/:path+', destination: `${productionOrigin}/:path*` },
];

export const config = {
  framework: 'vite',
  redirects: process.env.VERCEL_ENV === 'production' ? productionRoutes.map(route => ({
    ...route,
    has: [{ type: 'host', value: productionAlias.source }],
    permanent: false,
  })) : [],
  rewrites: [{ source: '/(.*)', destination: '/index.html' }],
};
