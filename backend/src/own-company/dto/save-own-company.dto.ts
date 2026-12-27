import { ArrayMaxSize, IsArray, IsString, Length, Matches, MaxLength } from 'class-validator';

export class SaveOwnCompanyDto {
  @IsString()
  @Length(1, 60, { message: 'Enter a name of up to 60 characters.' })
  name: string;

  /** What the cheapest paid plan costs a month, such as "$12". Empty when there is none. */
  @IsString()
  @MaxLength(20)
  @Matches(/^$|\d/, { message: 'Enter the price with a number, such as $12.' })
  price: string;

  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  features: string[];
}
