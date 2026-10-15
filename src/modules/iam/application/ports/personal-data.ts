export type DataRequestSummary = {
  id: string;
  tipo: string;
  estado: string;
  creadoEn: Date;
  descargas: { json: string; pdf: string; venceEn: Date } | null;
};
export abstract class PersonalDataQueries {
  abstract list(accountId: string): Promise<DataRequestSummary[]>;
  abstract download(
    id: string,
    format: string,
    expires: string,
    signature: string,
  ): Promise<Uint8Array>;
}
