// server/config/blockchain.js
const { Web3 } = require('web3');

const web3 = new Web3('http://localhost:7545');

// ⚠️ IMPORTANT: Replace this with your new contract address from Remix!
const CONTRACT_ADDRESS = '0x01acFDe7aFD7EF06c364C3D368279Cae46f0EC84';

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
				"internalType": "uint8",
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
				"internalType": "uint8",
				"name": "_category",
				"type": "uint8"
			},
			{
				"internalType": "uint8",
				"name": "_attribute",
				"type": "uint8"
			}
		],
		"name": "requestAccess",
		"outputs": [
			{
				"internalType": "uint8",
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
				"internalType": "uint8",
				"name": "role",
				"type": "uint8"
			},
			{
				"internalType": "string",
				"name": "patientId",
				"type": "string"
			},
			{
				"internalType": "uint8",
				"name": "category",
				"type": "uint8"
			},
			{
				"internalType": "uint8",
				"name": "attribute",
				"type": "uint8"
			},
			{
				"internalType": "uint256",
				"name": "timestamp",
				"type": "uint256"
			},
			{
				"internalType": "uint8",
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
						"internalType": "uint8",
						"name": "role",
						"type": "uint8"
					},
					{
						"internalType": "string",
						"name": "patientId",
						"type": "string"
					},
					{
						"internalType": "uint8",
						"name": "category",
						"type": "uint8"
					},
					{
						"internalType": "uint8",
						"name": "attribute",
						"type": "uint8"
					},
					{
						"internalType": "uint256",
						"name": "timestamp",
						"type": "uint256"
					},
					{
						"internalType": "uint8",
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
				"internalType": "uint8",
				"name": "",
				"type": "uint8"
			}
		],
		"stateMutability": "view",
		"type": "function"
	}
];

const contract = new web3.eth.Contract(contractABI, CONTRACT_ADDRESS);

module.exports = {
    web3,
    contract,
    CONTRACT_ADDRESS
};