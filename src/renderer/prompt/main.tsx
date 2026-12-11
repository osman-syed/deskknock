import { createRoot } from 'react-dom/client'
import { Prompt } from './Prompt'
import type { PromptOptions } from '../../core/prompt'

declare global {
  interface Window {
    // Not `window.prompt`: that is a DOM built-in and contextBridge cannot bind over it.
    dkPrompt: {
      load(): Promise<PromptOptions>
      submit(text: string): void
      cancel(): void
    }
  }
}

const root = createRoot(document.getElementById('root')!)
window.dkPrompt.load().then(
  (options) => {
    root.render(
      <Prompt options={options} onSubmit={(t) => window.dkPrompt.submit(t)} onCancel={() => window.dkPrompt.cancel()} />
    )
  },
  () => window.dkPrompt.cancel()
)
