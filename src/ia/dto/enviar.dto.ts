import { IsString, MaxLength, MinLength } from "class-validator";
import { ApiProperty, ApiSchema } from "@nestjs/swagger";

@ApiSchema({
  name: "EnviarMensagemDto",
  description: "Dados para enviar uma mensagem.",
})
export class EnviarMensagemDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  mensagem!: string;
}
