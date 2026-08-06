import TcpSocket from 'react-native-tcp-socket';
import { getConnectionInfo } from 'react-native-wifi-p2p';
import { useChatStore } from '../store/useChatStore';

let server = null;
let clientSocket = null;

export const startChatConnection = async () => {
    try {
        const info = await getConnectionInfo();
        if (!info.groupFormed) return;

        if (info.isGroupOwner) {
            server = TcpSocket.createServer((socket) => {
                clientSocket = socket;
                socket.on('data', (data) => {
                    useChatStore.getState().addMessage({ text: data.toString(), sender: 'other', id: Date.now().toString() });
                });
            }).listen({ port: 6000, host: '0.0.0.0' });
        } else {
            clientSocket = TcpSocket.createConnection({ port: 6000, host: info.groupOwnerAddress });
            clientSocket.on('data', (data) => {
                useChatStore.getState().addMessage({ text: data.toString(), sender: 'other', id: Date.now().toString() });
            });
        }
    } catch (error) { console.error("Socket Error:", error); }
};

export const sendMessage = (text) => {
    if (clientSocket) {
        clientSocket.write(text);
        useChatStore.getState().addMessage({ text, sender: 'me', id: Date.now().toString() });
    }
};

export const closeConnection = () => {
    if (clientSocket) clientSocket.destroy();
    if (server) server.close();
};