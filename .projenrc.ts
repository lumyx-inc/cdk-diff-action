import { typescript } from 'projen';
import {
  NodePackageManager,
  Transform,
  TypeScriptModuleResolution,
  UpgradeDependenciesSchedule,
} from 'projen/lib/javascript';
import { JsonPatch } from 'projen/lib/json-patch';
import {
  GitHubActionTypeScriptProject,
  RunsUsing,
} from 'projen-github-action-typescript';
const project = new GitHubActionTypeScriptProject({
  majorVersion: 2,
  defaultReleaseBranch: 'main',
  authorEmail: '43035978+corymhall@users.noreply.github.com',
  authorName: 'Cory Hall',
  packageManager: NodePackageManager.NPM,
  name: 'cdk-diff-action',
  githubOptions: {
    mergify: false,
  },
  projenrcTs: true,
  depsUpgradeOptions: {
    exclude: ['@aws-cdk/cloud-assembly-schema'],
    workflowOptions: {
      schedule: UpgradeDependenciesSchedule.WEEKLY,
    },
  },
  actionMetadata: {
    author: 'Cory Hall',
    branding: {
      color: 'orange',
      icon: 'message-square',
    },
    description:
      'The CDK Diff GitHub Action allows you to run CDK diff as part of your CI/CD workflow.',
    name: 'cdk-diff-action',
    inputs: {
      githubToken: {
        description: 'github token',
        required: true,
      },
      allowedDestroyTypes: {
        description:
          'Comma delimited list of resource types that are allowed to be destroyed',
        required: false,
        default: '',
      },
      failOnDestructiveChanges: {
        description: 'Whether or not destructive changes should fail the job',
        required: false,
        default: 'true',
      },
      stackSelectorPatterns: {
        description:
          'Comma delimited list of stack selector patterns. Use this to control which stages/stacks to diff. By default all stages & stacks are diffed\n\n' +
          '@see https://github.com/aws/aws-cdk-cli/tree/main/packages/%40aws-cdk/toolkit-lib#stack-selection',
        required: false,
        default: '',
      },
      stackSelectionStrategy: {
        description: [
          'Used in combination with "stackSelectorPatterns" to control which stacks to diff.',
          '',
          'Valid values are "all-stacks", "main-assembly", "only-single", "pattern-match",',
          '"pattern-must-match", "pattern-must-match-single"',
          '',
          '@default pattern-must-match if "stackSelectorPatterns" is provided, otherwise "all-stacks"',
          '@see https://github.com/aws/aws-cdk-cli/tree/main/packages/%40aws-cdk/toolkit-lib#stack-selection',
        ].join('\n'),
        default: 'all-stacks',
        required: false,
      },
      noFailOnDestructiveChanges: {
        description:
          'List of stages where breaking changes will not fail the build',
        required: false,
        default: '',
      },
      cdkOutDir: {
        description: 'The location of the CDK output directory',
        required: false,
        default: 'cdk.out',
      },
      diffMethod: {
        description: [
          'The method to create a stack diff.',
          '',
          "Valid values are 'change-set' or 'template-only'.",
          '',
          'Use changeset diff for the highest fidelity, including analyze resource replacements.',
          'In this method, diff will use the deploy role instead of the lookup role.',
          '',
          "Use template-only diff for a faster, less accurate diff that doesn't require",
          'permissions to create a change-set.',
        ].join('\n'),
        required: false,
        default: 'change-set',
      },
      defaultStageDisplayName: {
        description: 'An optional display name for the CDK default stage.',
        required: false,
        default: 'DefaultStage',
      },
      title: {
        description: 'An optional title for each diff comment on the PR.',
        required: false,
        default: '',
      },
    },
    runs: {
      // TODO: update to RunsUsing.NODE_24 after PR https://github.com/projen/projen-github-action-typescript/pull/529 is merged and released
      using: 'node24' as RunsUsing,
      main: 'dist/index.js',
    },
  },
  prettier: true,
  prettierOptions: {
    settings: {
      singleQuote: true,
    },
  },
  eslintOptions: {
    dirs: [],
    prettier: true,
  },
  deps: [
    '@aws-cdk/cloudformation-diff',
    '@aws-cdk/cloud-assembly-api',
    '@aws-cdk/toolkit-lib',
    '@aws-sdk/client-cloudformation',
    '@octokit/webhooks-definitions',
    '@aws-cdk/cloud-assembly-schema',
    'fs-extra',
  ],
  devDeps: [
    'mock-fs@^5',
    '@types/mock-fs@^4',
    'projen-github-action-typescript',
    '@types/fs-extra',
    '@swc/core',
    '@swc/jest',
  ],
  tsconfig: {
    compilerOptions: {
      lib: ['es2022', 'esnext'],
      // @octokit/core v7 (via @actions/github v8) publishes its types behind
      // package-exports subpaths, which classic "node" resolution can't see.
      module: 'nodenext',
      moduleResolution: TypeScriptModuleResolution.NODE_NEXT,
      // @actions/github v8's .d.ts imports @octokit/core/dist-types/types,
      // a subpath @octokit/core v7's exports map doesn't expose (it only
      // exports "./types"), so nodenext resolution needs this escape hatch.
      paths: {
        '@octokit/core/dist-types/types': [
          './node_modules/@octokit/core/dist-types/types.d.ts',
        ],
      },
    },
  },
  tsconfigDev: {
    compilerOptions: {
      lib: ['es2022', 'esnext'],
      module: 'nodenext',
      moduleResolution: TypeScriptModuleResolution.NODE_NEXT,
      paths: {
        '@octokit/core/dist-types/types': [
          './node_modules/@octokit/core/dist-types/types.d.ts',
        ],
      },
    },
  },
  jestOptions: {
    configFilePath: 'jest.config.json',
  },
  minNodeVersion: '24',
  workflowNodeVersion: '24',
  // TypeScript 7 is the native (Go) compiler and drops the JS compiler API
  // that ts-node, ts-jest, and typescript-eslint (peer: <6.1) all depend on.
  // Hold the 5.x line until that toolchain catches up.
  typescriptVersion: '~5.9.3',
});

const projenProject = project as unknown as typescript.TypeScriptProject;

// Supply-chain hardening: block dependency lifecycle scripts during install.
// The only install-time scripts in the tree (@swc/core, unrs-resolver
// postinstalls) are binary-download fallbacks; both ship their platform
// binaries as optionalDependencies, so skipping them is safe.
project.npmrc.addConfig('ignore-scripts', 'true');

// @actions/core v2 and @actions/github v8 depend on undici 6; the 5.x line
// pulled in by the projen-github-action-typescript defaults is EOL with
// unpatched CVEs (GHSA-g9mf-h72j-4rw9 et al.). Stay below @actions/core v3 /
// @actions/github v9: those are ESM-only with an import-only exports map.
// tsc (nodenext) accepts them, but jest's resolver and ncc's CJS bundling
// both fail to resolve them (verified against 3.0.1 / 9.1.1).
project.addDeps('@actions/core@^2.0.3', '@actions/github@^8.0.1');

// Force patched versions of transitive deps whose parents declare a range
// that allows a vulnerable version. Each entry is a floor with a cap below
// the next major. The picomatch overrides are scoped so the picomatch@4 copy
// used for stack selection is left alone.
projenProject.package.file.addOverride('overrides', {
  'fast-xml-parser': '^5.7.1',
  'fast-xml-builder': '^1.1.7',
  'minimatch@3': '^3.1.5',
  // No patched release exists on the minimatch 10 line or on the glob 10,
  // 13, and 14 lines. Their consumers (jest and test-exclude, dev only) call
  // only the API that minimatch 11 and glob 15 keep.
  'minimatch@10': '^11.0.25',
  'minimatch@11': '^11.0.25',
  glob: '^15.0.14',
  'semver@6': '^6.3.2',
  'semver@7': '^7.8.6',
  micromatch: { picomatch: '^2.3.2' },
  anymatch: { picomatch: '^2.3.2' },
  'jest-util': { picomatch: '^2.3.2' },
});

// There doesn't seem to be a way to specify --target for individual dependencies so
// adding a separate task to handle always doing a major upgrade to `@aws-cdk/cloud-assembly-schema`
// @see https://github.com/aws/aws-cdk/blob/main/packages/aws-cdk-lib/cloud-assembly-schema/README.md#versioning
project.upgradeWorkflow?.postUpgradeTask.prependSpawn(
  projenProject.addTask('upgrade-cloud-assembly-schema', {
    env: {
      CI: '0',
    },
    steps: [
      {
        exec: 'npx npm-check-updates@16 --upgrade --target=latest --peer --dep=prod --filter=@aws-cdk/cloud-assembly-schema',
      },
      { exec: 'npm install' },
      { exec: 'npm update @aws-cdk/cloud-assembly-schema' },
      { exec: 'npx projen' },
    ],
  }),
);

const jestConfig = projenProject.tryFindObjectFile('jest.config.json');
jestConfig?.patch(JsonPatch.remove('/preset'));
jestConfig?.patch(JsonPatch.remove('/globals'));
jestConfig?.patch(
  JsonPatch.add('/transform', {
    '^.+\\.(t|j)sx?$': new Transform('@swc/jest'),
  }),
);
// The @octokit v7+ chain pulled in by @actions/github v8 is ESM-only; jest
// resolves it via the "default" export condition, so it just needs @swc/jest
// to transpile it to CJS instead of being ignored as node_modules.
jestConfig?.patch(
  JsonPatch.add('/transformIgnorePatterns', [
    '/node_modules/(?!(@octokit|universal-user-agent|before-after-hook)/)',
  ]),
);
project.tasks.addTask('gh-release', {
  exec: 'ts-node projenrc/release-version.ts',
});

// projen pins an older release of this action than Dependabot proposes.
// Without this override, the next `npx projen` discards the Dependabot bump.
project.github?.actions.set(
  'peter-evans/create-pull-request',
  'peter-evans/create-pull-request@v8.1.5',
);

// setup merge queue
const buildWorkflow = project.github?.tryFindWorkflow('build');
buildWorkflow?.on({
  mergeGroup: {
    branches: ['main'],
  },
});
buildWorkflow?.file?.patch(
  JsonPatch.replace(
    '/jobs/build/steps/4/run',
    [
      'git add .',
      'git diff --staged --patch --binary --exit-code > repo.patch || echo "self_mutation_happened=true" >> $GITHUB_OUTPUT',
    ].join('\n'),
  ),
);
buildWorkflow?.file?.patch(
  JsonPatch.add('/jobs/build/steps/5/with/retention-days', 1),
);

project.tasks.tryFind('release')?.spawn(
  project.addTask('copy-files', {
    exec: [
      'cp package.json dist/',
      'cp package-lock.json dist/',
      'cp -r projenrc dist/',
      'cp tsconfig.json dist/',
    ].join(' && '),
  }),
);

const releaseWorkflow = project.github?.tryFindWorkflow('release');
releaseWorkflow?.file?.patch(
  JsonPatch.add('/jobs/release/steps/8/with/retention-days', 1),
);
releaseWorkflow?.file?.patch(
  JsonPatch.replace(
    '/jobs/release_github/steps/3/run',
    [
      'mv dist/package.json ./',
      'mv dist/package-lock.json ./',
      'mv dist/projenrc ./',
      'mv dist/tsconfig.json ./',
      'npm ci',
      'npx ts-node projenrc/release-version.ts',
    ].join('\n'),
  ),
);

project.gitignore.exclude('dist/package.json');
project.gitignore.exclude('dist/projenrc');
project.gitignore.exclude('dist/bin');

projenProject.packageTask.reset();
projenProject.packageTask.exec(
  'cp node_modules/@aws-cdk/aws-service-spec/db.json.gz ./ && ncc build --external fsevents --source-map --license licenses.txt',
);

project.synth();
