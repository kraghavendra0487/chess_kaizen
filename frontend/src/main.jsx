import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import './index.css'
import ChessBoardPage from './pages/ChessBoardPage.jsx'
import Layout from './Layout.jsx'
import AnalyzePage from './Analyze.jsx'

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      {
        index: true,
        element: <ChessBoardPage />
      },
      {
        path: 'analyze',
        element: <AnalyzePage />
      }
    ]
  }
])

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
