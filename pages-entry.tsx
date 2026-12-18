import React from 'react'
import {createRoot} from 'react-dom/client'
import Terminal from './app/page'
import './app/globals.css'
import './app/blogs.css'
import './app/intelligence.css'
import './app/radar.css'
import './app/scope.css'
createRoot(document.getElementById('root')!).render(<Terminal/>)
