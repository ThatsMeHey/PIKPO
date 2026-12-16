import { createApp } from 'vue'
import './styles.css'
import { getTheme, setTheme } from './api' 
import App from './App.vue'
import router from './router'

setTheme(getTheme())    

createApp(App).use(router).mount('#app')