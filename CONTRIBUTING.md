# Contributing to Reverse Funnel Calculator

Thanks for wanting to help. Small, focused changes are the easiest to review.

## Before you start

- For a bug, open an issue with the steps to see it. For a new feature, open an issue first so we can agree on the shape before you write code.
- For a security problem, do not open a public issue. Follow [SECURITY.md](SECURITY.md).

## Changing the math

All of the math lives in `funnel.js`, which has no page code in it. The README section "How it is worked out" states every formula and the rounding rule, and `test/funnel.test.js` checks them.

- Work at full precision. Round a count up only when it is shown, and never round from an already rounded figure.
- No statistics, no industry benchmarks and no company names. The example's numbers are made up and say so.
- A change to the link format in `share.js` changes what an old shared link means. Say so in the pull request. A new input goes in as an optional key, so links made before it keep loading.

## Rules for a change

- No dependencies. The project has none, and a test fails if one is added.
- No network code. Nothing here sends data anywhere, and that is a promise to the people who use it.
- The page must keep working from a plain file with no build step, and the content security policy in `index.html` stays as strict as it is.
- Every change in behavior comes with a test.
- Sample numbers are made up. Never commit a real company's numbers or name.
- Plain words in text people read. No em dashes.

## Run the tests

```bash
npm test
```

There is no install step.

## Send the change

1. Fork the repository and make a branch.
2. Make the change with its test.
3. Run the tests.
4. Open a pull request that says what changed and why.

By contributing, you agree that your work is released under the [MIT license](LICENSE).
