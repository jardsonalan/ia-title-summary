import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const TAMANHO_CHAVE = 64;

function derivar(senha: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(senha, salt, TAMANHO_CHAVE, (erro, chave) =>
      erro ? reject(erro) : resolve(chave),
    );
  });
}

export async function hashSenha(senha: string): Promise<string> {
  const salt = randomBytes(16);
  const chave = await derivar(senha, salt);
  return `scrypt$${salt.toString("hex")}$${chave.toString("hex")}`;
}

export async function verificarSenha(
  senha: string,
  armazenado: string,
): Promise<boolean> {
  const [algoritmo, saltHex, hashHex] = armazenado.split("$");
  if (algoritmo !== "scrypt" || !saltHex || !hashHex) return false;

  const esperado = Buffer.from(hashHex, "hex");
  const obtido = await derivar(senha, Buffer.from(saltHex, "hex"));

  return esperado.length === obtido.length && timingSafeEqual(esperado, obtido);
}
