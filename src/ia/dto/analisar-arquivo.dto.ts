import { IsString, MaxLength, MinLength } from "class-validator";
import { ApiProperty, ApiSchema } from "@nestjs/swagger";

@ApiSchema({
  name: "AnalisarArquivoDto",
  description: "Dados para analisar um arquivo.",
})
export class AnalisarArquivoDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  prompt!: string;
}
