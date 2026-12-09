import { IsString, MaxLength, MinLength } from "class-validator";
import { ApiProperty, ApiSchema } from "@nestjs/swagger";

@ApiSchema({
  name: "ResponderDto",
  description: "Dados para enviar uma resposta.",
})
export class ResponderDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  mensagem!: string;
}
