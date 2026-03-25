// server/config/blockchain.js
const { Web3 } = require('web3');

// Connect to Ganache (your local blockchain)
const web3 = new Web3('http://localhost:7545');

// ⚠️ IMPORTANT: Replace this with your actual contract address from Remix!
const CONTRACT_ADDRESS = '0xB02D748a0C3cdc58A398Ff879F2bdE468b920BE3'; // After deploying, paste your contract address here

// 📋 Your ABI from Remix
const contractABI = [
	{
		"anonymous": false,
		"inputs": [
			{
				"indexed": true,
				"internalType": "address",
				"name": "requester",
				"type": "address"
			},
			{
				"indexed": false,
				"internalType": "enum EHealthAccess.Role",
				"name": "role",
				"type": "uint8"
			},
			{
				"indexed": false,
				"internalType": "string",
				"name": "patientId",
				"type": "string"
			},
			{
				"indexed": false,
				"internalType": "bool",
				"name": "granted",
				"type": "bool"
			}
		],
		"name": "AccessLogged",
		"type": "event"
	},
	{
		"inputs": [
			{
				"internalType": "string",
				"name": "_patientId",
				"type": "string"
			},
			{
				"internalType": "enum EHealthAccess.DataCategory",
				"name": "_category",
				"type": "uint8"
			}
		],
		"name": "requestAccess",
		"outputs": [
			{
				"internalType": "enum EHealthAccess.AccessLevel",
				"name": "decision",
				"type": "uint8"
			},
			{
				"internalType": "bool",
				"name": "granted",
				"type": "bool"
			}
		],
		"stateMutability": "nonpayable",
		"type": "function"
	},
	{
		"inputs": [],
		"stateMutability": "nonpayable",
		"type": "constructor"
	},
	{
		"inputs": [
			{
				"internalType": "uint256",
				"name": "",
				"type": "uint256"
			}
		],
		"name": "accessLogs",
		"outputs": [
			{
				"internalType": "address",
				"name": "requester",
				"type": "address"
			},
			{
				"internalType": "enum EHealthAccess.Role",
				"name": "role",
				"type": "uint8"
			},
			{
				"internalType": "string",
				"name": "patientId",
				"type": "string"
			},
			{
				"internalType": "enum EHealthAccess.DataCategory",
				"name": "category",
				"type": "uint8"
			},
			{
				"internalType": "uint256",
				"name": "timestamp",
				"type": "uint256"
			},
			{
				"internalType": "enum EHealthAccess.AccessLevel",
				"name": "decision",
				"type": "uint8"
			},
			{
				"internalType": "bool",
				"name": "granted",
				"type": "bool"
			}
		],
		"stateMutability": "view",
		"type": "function"
	},
	{
		"inputs": [],
		"name": "getLogCount",
		"outputs": [
			{
				"internalType": "uint256",
				"name": "",
				"type": "uint256"
			}
		],
		"stateMutability": "view",
		"type": "function"
	},
	{
		"inputs": [],
		"name": "getLogs",
		"outputs": [
			{
				"components": [
					{
						"internalType": "address",
						"name": "requester",
						"type": "address"
					},
					{
						"internalType": "enum EHealthAccess.Role",
						"name": "role",
						"type": "uint8"
					},
					{
						"internalType": "string",
						"name": "patientId",
						"type": "string"
					},
					{
						"internalType": "enum EHealthAccess.DataCategory",
						"name": "category",
						"type": "uint8"
					},
					{
						"internalType": "uint256",
						"name": "timestamp",
						"type": "uint256"
					},
					{
						"internalType": "enum EHealthAccess.AccessLevel",
						"name": "decision",
						"type": "uint8"
					},
					{
						"internalType": "bool",
						"name": "granted",
						"type": "bool"
					}
				],
				"internalType": "struct EHealthAccess.AccessLog[]",
				"name": "",
				"type": "tuple[]"
			}
		],
		"stateMutability": "view",
		"type": "function"
	},
	{
		"inputs": [],
		"name": "getMyRole",
		"outputs": [
			{
				"internalType": "enum EHealthAccess.Role",
				"name": "",
				"type": "uint8"
			}
		],
		"stateMutability": "view",
		"type": "function"
	},
	{
		"inputs": [
			{
				"internalType": "address",
				"name": "",
				"type": "address"
			}
		],
		"name": "userRoles",
		"outputs": [
			{
				"internalType": "enum EHealthAccess.Role",
				"name": "",
				"type": "uint8"
			}
		],
		"stateMutability": "view",
		"type": "function"
	}
];

// Create contract instance
const contract = new web3.eth.Contract(contractABI, CONTRACT_ADDRESS);

module.exports = {
    web3,
    contract,
    CONTRACT_ADDRESS
};
