export interface PublicationResult {
  status: 'applied' | 'unchanged' | 'conflict' | 'insufficient';
  affected: number[];
}
