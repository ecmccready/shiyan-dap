/*
 * M724 Tiny Per-Shape Specialization Wrapper linking against libshiyan_m724_ukernel.so:
 */
extern void sy_m724_nv2_mr4(const double *A, const double *B, double *C, int batch, int m, int n, int k);
extern void sy_m724_nv3_mr4(const double *A, const double *B, double *C, int batch, int m, int n, int k);

int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused_family) {
  (void)variant_id; (void)bias; (void)fused_family;
  const int nv = (n + 7) >> 3;
  if (nv == 2) { sy_m724_nv2_mr4(A, B, C, batch, m, n, k); return 1; }
  if (nv == 3) { sy_m724_nv3_mr4(A, B, C, batch, m, n, k); return 1; }
  return 0;
}
int shiyan_struct_probe(const char *variant_id) { (void)variant_id; return 1; }
int shiyan_generated_kernel(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                            int batch, int m, int n, int k, int fused_family) {
  return shiyan_struct_gemm(variant_id, A, B, C, bias, batch, m, n, k, fused_family);
}
