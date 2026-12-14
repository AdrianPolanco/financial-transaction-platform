export interface UseCase<TIn, TOut> {
  execute(req: TIn): Promise<TOut>;
}
