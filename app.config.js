module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  if (!googleServicesFile) return config;
  return {
    ...config,
    android: { ...config.android, googleServicesFile },
    plugins: [...(config.plugins ?? []), ['expo-notifications', { defaultChannel: 'avisos' }]],
  };
};
