const { createRunOncePlugin, withProjectBuildGradle } = require('@expo/config-plugins');

const REPO_SNIPPET = `    def asyncStorageLocalRepo = new File(rootDir, "../node_modules/@react-native-async-storage/async-storage/android/local_repo")
    if (asyncStorageLocalRepo.exists()) {
      maven { url asyncStorageLocalRepo.toURI() }
    }
`;

function addAsyncStorageLocalRepo(buildGradle) {
  if (buildGradle.includes('asyncStorageLocalRepo')) {
    return buildGradle;
  }

  const repositoriesBlock = '  repositories {';
  if (!buildGradle.includes(repositoriesBlock)) {
    return buildGradle;
  }

  return buildGradle.replace(repositoriesBlock, `${repositoriesBlock}\n${REPO_SNIPPET}`);
}

const withAsyncStorageLocalRepo = (config) =>
  withProjectBuildGradle(config, (config) => {
    if (config.modResults.language === 'groovy') {
      config.modResults.contents = addAsyncStorageLocalRepo(config.modResults.contents);
    }

    return config;
  });

module.exports = createRunOncePlugin(
  withAsyncStorageLocalRepo,
  'withAsyncStorageLocalRepo',
  '1.0.0'
);
