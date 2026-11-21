import { useState } from 'react'
import { VERSIONS_COPY } from '../copy/versions'

function Versions(): React.JSX.Element {
  const [versions] = useState(window.electron.process.versions)

  return (
    <ul className="versions">
      <li className="electron-version">
        {VERSIONS_COPY.electron} v{versions.electron}
      </li>
      <li className="chrome-version">
        {VERSIONS_COPY.chromium} v{versions.chrome}
      </li>
      <li className="node-version">
        {VERSIONS_COPY.node} v{versions.node}
      </li>
    </ul>
  )
}

export default Versions
