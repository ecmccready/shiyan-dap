// Self-checking bench for the experimental V0.3 face-sum fragment.
// Expected columns are produced by the frozen TypeScript recovery rule.
// software simulation + place-and-route estimate only; power needs real board; not a physical chip claim.
`timescale 1ns/1ps

module tb_face_sum_recovery_v03;
  reg clk;
  reg [15:0] s0, s1, s2, s3;
  wire [15:0] total, face0, face1, face2, face3;
  wire header_ok;

  face_sum_recovery_v03 dut (
    .clk(clk),
    .s0(s0),
    .s1(s1),
    .s2(s2),
    .s3(s3),
    .total(total),
    .face0(face0),
    .face1(face1),
    .face2(face2),
    .face3(face3),
    .header_ok(header_ok)
  );

  initial clk = 1'b0;
  always #5 clk = ~clk;

  integer fd, code, mismatches, vectors;
  reg [15:0] exp_total, exp_f0, exp_f1, exp_f2, exp_f3;

  initial begin
    mismatches = 0;
    vectors = 0;
    s0 = 16'd0;
    s1 = 16'd0;
    s2 = 16'd0;
    s3 = 16'd0;
    fd = $fopen("hw/virtual-silicon-exp/tb/vectors.txt", "r");
    if (fd == 0) begin
      $display("VECTOR_FILE_MISSING");
      $finish(1);
    end
    @(negedge clk);
    while (!$feof(fd)) begin
      code = $fscanf(fd, "%h %h %h %h %h %h %h %h %h\n", s0, s1, s2, s3, exp_total, exp_f0, exp_f1, exp_f2, exp_f3);
      if (code == 9) begin
        @(posedge clk);
        @(negedge clk);
        @(posedge clk);
        @(negedge clk);
        vectors = vectors + 1;
        if (header_ok !== 1'b1 || total !== exp_total || face0 !== exp_f0 || face1 !== exp_f1 || face2 !== exp_f2 || face3 !== exp_f3) begin
          mismatches = mismatches + 1;
        end
      end
    end
    $fclose(fd);
    $display("RTL_SIM_VECTORS %0d", vectors);
    $display("RTL_SIM_MISMATCHES %0d", mismatches);
    if (vectors == 0 || mismatches != 0) $finish(1);
    $finish(0);
  end
endmodule
