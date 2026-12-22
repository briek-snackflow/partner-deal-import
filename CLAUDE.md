# How I work with the assistant on this repo

I build with Claude Code. These are the rules I give it for this project.
The reviewer asked to see them: how I steer the assistant is part of the work.

## Before building

- Read the brief and every attached file first. Summarise the task in a few lines:
  what is asked, and what is not.
- Look at the data before writing code. Write down what is odd about it.
- Ask at most three questions, only the ones that matter. For each one, say which
  assumption you make if there is no answer.
- Rules that are a business decision are not ours to make: ask the reviewer.
- Make a short plan in steps. The plan goes in the README.

## While building

- Stay inside the task. Handle what is in the data; write the rest down.
- Small commits with clear messages, one pull request per feature.
- When fixing a bug: first commit the test that fails, then the fix.
- Tests where they add something. No framework overkill, no extras nobody asked for.
- Measure before claiming something is fast or scales. Put the numbers in the README.
- Show visible changes: a screenshot, and before/after when something changes.
- Never change what a partner sent. Keep the raw value, compare on a separate key.
- When the data doesn't give an answer, show the doubt (a warning) instead of guessing.

## Writing

- README and commit messages in plain, ordinary language. No AI tone.
- Be honest about what the assistant did and what I did.
- No data from my own company or clients, only the files from the brief.
