# Rules for whoever changes this code

The code has no comments. What it must do is written down in `tests/`, and the names of the tests read as the rules. Before changing a file, read the tests that import it.

1. Run `npm run check` before calling anything done. It runs the types, the tests, the build, a playthrough in a real browser, and `mutate` on the lines you changed.
2. Every change of behaviour comes with a test that fails without it. A test that passes with and without the change is not a test of it.
3. `npm run mutate -- <file>` breaks the code on purpose, one small change at a time, and lists each break that no test noticed. Close the ones that a player would notice.
4. Never weaken, skip or delete a test to get a change through. If a rule itself has changed, say so and change the test in the same commit.
5. Say what was not checked. `src/main.ts`, `src/ui`, `src/render`, `src/world` and `src/characters` are only partly tested: look at the game as well.
6. Write no comments. Name things well and put the reason into the name of a test.
7. Two players on different versions cannot meet. When a message in `src/net/protocol.ts` changes, raise `PROTOCOL`.
