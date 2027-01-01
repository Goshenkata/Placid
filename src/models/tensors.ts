import { Tensor } from "@huggingface/transformers";

/** Fills shorter rows with zeros, so that all rows are equally long. The attention mask hides the zeros from the model. */
export function paddedRows(rows: number[][]): number[][] {
    const rowLength = Math.max(...rows.map((row) => row.length));
    return rows.map((row) => [...row, ...Array<number>(rowLength - row.length).fill(0)]);
}

/** A list becomes a 1D tensor, a list of equally long rows a 2D one. */
export function int64Tensor(values: number[] | number[][]): Tensor {
    const dims = Array.isArray(values[0]) ? [values.length, values[0].length] : [values.length];
    return new Tensor("int64", BigInt64Array.from(values.flat(), BigInt), dims);
}
