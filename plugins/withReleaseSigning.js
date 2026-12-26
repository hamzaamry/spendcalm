// Signs the release build with the key in ~/.config/spendcalm/keystore.properties
// (storeFile, storePassword, keyAlias, keyPassword), or with the debug key when
// there is none. The android/ folder is generated, so the key can't live there.
const { withAppBuildGradle } = require('expo/config-plugins');

const KEY_FILE = "new File(System.getProperty('user.home'), '.config/spendcalm/keystore.properties')";

const SIGNING = `
        spendcalm {
            def props = new Properties()
            def propsFile = ${KEY_FILE}
            if (propsFile.exists()) {
                propsFile.withInputStream { props.load(it) }
                storeFile file(props['storeFile'])
                storePassword props['storePassword']
                keyAlias props['keyAlias']
                keyPassword props['keyPassword']
            }
        }`;

module.exports = (config) =>
  withAppBuildGradle(config, (config) => {
    let gradle = config.modResults.contents;
    if (!gradle.includes('spendcalm {')) {
      gradle = gradle.replace(/signingConfigs \{/, `signingConfigs {${SIGNING}`).replace(
        /(release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
        `$1signingConfig(${KEY_FILE}.exists() ? signingConfigs.spendcalm : signingConfigs.debug)`
      );
      if (!gradle.includes('signingConfigs.spendcalm')) throw new Error('withReleaseSigning: release block not found');
    }
    config.modResults.contents = gradle;
    return config;
  });
