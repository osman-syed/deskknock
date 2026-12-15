import { createRoot } from 'react-dom/client'
import { Prompt } from './Prompt'
import type { PromptOptions } from '../../core/prompt'

declare global {
  interface Window {
    // Not `window.prompt`: that is a DOM built-in and contextBridge cannot bind over it.
    dkPrompt: {
      load(): Promise<PromptOptions>
      /** Resolves to an error to show (window stays open), or null (main closes the window). */
      submit(text: string, pose?: string): Promise<string | null>
      /** A chip was clicked: same result contract as submit. */
      chip(index: number): Promise<string | null>
      cancel(): void
    }
  }
}

const root = createRoot(document.getElementById('root')!)
window.dkPrompt.load().then(
  (options) => {
    root.render(
      <Prompt
        options={options}
        onSubmit={(t, pose) => window.dkPrompt.submit(t, pose)}
        onChip={(i) => window.dkPrompt.chip(i)}
        onCancel={() => window.dkPrompt.cancel()}
      />
    )
  },
  () => window.dkPrompt.cancel()
)
