import {
  ArrayMaxSize,
  IsArray,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiSchema } from "@nestjs/swagger";

@ApiSchema({
  name: "CorrigirResumoDto",
  description: "Dados para corrigir um resumo.",
})
export class CorrigirResumoDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  titulo!: string;

  @ApiProperty()
  @IsString()
  @MinLength(40)
  @MaxLength(300)
  resumo!: string;

  @ApiProperty()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(200, { each: true })
  pontosImportantes!: string[];
}
