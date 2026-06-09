import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null, info: null } }
  componentDidCatch(error, info) { this.setState({ error, info }) }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: 'monospace', background: '#0a0f1a', color: '#f8fafc', minHeight: '100vh' }}>
          <div style={{ color: '#f87171', fontSize: 18, fontWeight: 700, marginBottom: 16 }}>
            ⚠ Error en Gestión Importadora
          </div>
          <div style={{ color: '#d9b45e', marginBottom: 12 }}>
            {String(this.state.error)}
          </div>
          <pre style={{ color: '#94a3b8', fontSize: 11, whiteSpace: 'pre-wrap', background: '#060c1a', padding: 16, borderRadius: 8 }}>
            {this.state.info?.componentStack}
          </pre>
          <button onClick={() => {
              if (window.confirm('Esto eliminará todos los datos de Gestión Importadora. ¿Continuar?')) {
                const keysToRemove = []
                for (let i = 0; i < localStorage.length; i++) {
                  const k = localStorage.key(i)
                  if (k && k.startsWith('jet::')) keysToRemove.push(k)
                }
                keysToRemove.forEach(k => localStorage.removeItem(k))
                try { indexedDB.deleteDatabase('JetManagerDB') } catch {}
                window.location.reload()
              }
            }}
            style={{ marginTop: 20, padding: '10px 20px', background: '#c75f1e', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 14 }}>
            Limpiar datos Gestión Importadora y reiniciar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
)
