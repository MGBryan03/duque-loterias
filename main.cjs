const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  // Configura a janela nativa do aplicativo para computador
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "Sorteios Core — Central Administrativa e PDV",
    autoHideMenuBar: true, // Esconde a barra de menus da internet para parecer um app nativo
    icon: path.join(__dirname, 'public/favicon.ico'), // Ícone do seu programa
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // Carrega o endereço local onde o seu Vite roda o sistema
  mainWindow.loadURL('http://localhost:8080'); 

  // Se a janela for fechada, encerra o processo do app
  mainWindow.on('closed', function () {
    app.quit();
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});