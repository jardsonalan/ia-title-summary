import { UnauthorizedException } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { hashSenha } from "./senha";

describe("AuthService", () => {
  const findUnique = vi.fn();
  const signAsync = vi.fn();
  let service: AuthService;
  let hash: string;

  beforeAll(async () => {
    hash = await hashSenha("senha-correta");
  });

  beforeEach(() => {
    vi.resetAllMocks();
    signAsync.mockResolvedValue("token-jwt");
    service = new AuthService(
      { usuario: { findUnique } } as never,
      { signAsync } as never,
    );
  });

  it("autentica com e-mail e senha corretos", async () => {
    findUnique.mockResolvedValue({
      id: "u1",
      nome: "Ian",
      papel: "ATENDENTE",
      senhaHash: hash,
    });

    await expect(
      service.login("Ian@Exemplo.test", "senha-correta"),
    ).resolves.toEqual({
      accessToken: "token-jwt",
      usuario: { id: "u1", nome: "Ian", papel: "ATENDENTE" },
    });
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: "ian@exemplo.test" } }),
    );
    expect(signAsync).toHaveBeenCalledWith({ sub: "u1" });
  });

  it("recusa senha errada", async () => {
    findUnique.mockResolvedValue({
      id: "u1",
      nome: "Ian",
      papel: "ATENDENTE",
      senhaHash: hash,
    });

    await expect(service.login("ian@exemplo.test", "errada")).rejects.toThrow(
      "E-mail ou senha inválidos",
    );
    expect(signAsync).not.toHaveBeenCalled();
  });

  it("dá a mesma resposta para e-mail inexistente", async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      service.login("ninguem@exemplo.test", "qualquer"),
    ).rejects.toThrow(new UnauthorizedException("E-mail ou senha inválidos"));
  });

  it("recusa usuário sem senha cadastrada", async () => {
    findUnique.mockResolvedValue({
      id: "u2",
      nome: "X",
      papel: "SOLICITANTE",
      senhaHash: null,
    });

    await expect(
      service.login("x@exemplo.test", "senha-correta"),
    ).rejects.toThrow("E-mail ou senha inválidos");
  });
});
