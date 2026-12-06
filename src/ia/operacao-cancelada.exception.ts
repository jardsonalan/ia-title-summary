import { HttpException } from "@nestjs/common";

/**
 * O cliente encerrou a requisição antes de a operação terminar.
 * 499 não é um status oficial (convenção do nginx): o cliente já foi
 * embora, então o código serve só para log e para a observabilidade.
 */
export class OperacaoCanceladaException extends HttpException {
  constructor() {
    super("Operação cancelada pelo cliente", 499);
  }
}
