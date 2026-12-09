import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";
import { ApiProperty, ApiSchema } from "@nestjs/swagger";

@ApiSchema({
  name: "LoginDto",
  description: "Dados para login.",
})
export class LoginDto {
  @ApiProperty()
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  senha!: string;
}
