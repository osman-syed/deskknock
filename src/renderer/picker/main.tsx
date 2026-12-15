import { createRoot } from 'react-dom/client'
import { Picker, type PickerApi } from './Picker'

declare global {
  interface Window { picker: PickerApi }
}

createRoot(document.getElementById('root')!).render(<Picker api={window.picker} />)
