const express = require('express');
const cors = require('cors');
const { ExpressPeerServer } = require('peer');

const app = express();
const port = 3001;

app.use(cors());
app.use(express.static('public'));

const server = app.listen(port, () => {
	// console.log(`\n🚀 Server listening on port ${port}`);
});

// Create PeerJS server
const peerServer = ExpressPeerServer(server, {
	debug: true,
	path: '/peerjs'
});

app.use('/peerjs', peerServer);

// Handle peer server events
peerServer.on('connection', (client) => {
	// console.log('✓ Peer client connected:', client.id);
});

peerServer.on('disconnect', (client) => {
	// console.log('✗ Peer client disconnected:', client.id);
});

// console.log(`📡 WebSocket endpoint: ws://localhost:${port}/peerjs\n`);
