# Nabitab

Let your AI agent use your own logged-in Chrome.

This package installs the Nabitab native host (`nabitab.exe`, Windows x64). You also need the Nabitab Chrome extension.

## Install

```powershell
npx nabitab install
```

This copies `nabitab.exe` to `%USERPROFILE%\.nabitab` and registers it with Chrome. After that, npm is no longer needed.

## Connect an agent

- In Chrome, click the Nabitab icon, open **Agents**, and click **Connect** (or **Connect all**).
- Or from a terminal: `npx nabitab agents`, then `npx nabitab connect <id>`.
- For an agent that isn't listed, run `npx nabitab prompt` and paste the output into that agent.

Restart the agent afterwards so it loads the Nabitab tools.
