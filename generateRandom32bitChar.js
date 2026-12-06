import crypto from 'node:crypto'

function generateRandom32bitChar(length=32){
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

      let result = '';

      for(let i=0; i<length; i++){
        result += chars[crypto.randomInt(0, chars.length)];
      }
      return result;
}

console.log(generateRandom32bitChar(32))
