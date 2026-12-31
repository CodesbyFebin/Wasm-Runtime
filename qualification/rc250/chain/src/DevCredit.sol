// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
// Local development token only. No public deployment or real-value use.
contract DevCredit {
    string public constant name = "ABP Devnet Credit";
    string public constant version = "1";
    string public constant symbol = "ABPD";
    uint8 public constant decimals = 0;
    uint256 public constant totalSupply = 1000;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(bytes32 => bool)) public authorizationState;
    bytes32 public immutable DOMAIN_SEPARATOR;
    bytes32 constant TYPEHASH = keccak256("TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)");
    event Transfer(address indexed from, address indexed to, uint256 value);
    event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce);
    constructor(address payer) {
        require(block.chainid == 31337 && payer != address(0), "devnet only");
        balanceOf[payer] = totalSupply;
        DOMAIN_SEPARATOR = keccak256(abi.encode(keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"), keccak256(bytes(name)), keccak256(bytes(version)), block.chainid, address(this)));
        emit Transfer(address(0), payer, totalSupply);
    }
    function transferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce,uint8 v,bytes32 r,bytes32 s) external {
        require(block.chainid == 31337 && block.timestamp > validAfter && block.timestamp < validBefore, "scope/time");
        require(from != address(0) && to != address(0) && value > 0 && !authorizationState[from][nonce], "authorization");
        require((v == 27 || v == 28) && uint256(s) <= 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0, "signature");
        bytes32 digest = keccak256(abi.encodePacked(hex"1901", DOMAIN_SEPARATOR, keccak256(abi.encode(TYPEHASH,from,to,value,validAfter,validBefore,nonce))));
        require(ecrecover(digest,v,r,s) == from, "signer");
        authorizationState[from][nonce] = true;
        balanceOf[from] -= value;
        balanceOf[to] += value;
        emit AuthorizationUsed(from,nonce);
        emit Transfer(from,to,value);
    }
}
