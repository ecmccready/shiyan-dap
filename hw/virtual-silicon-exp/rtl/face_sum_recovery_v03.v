// Experimental Virtual Silicon V0.3 fragment.
// 4D-SCP STUB face-sum skip-and-recovery only. Not production RTL.
// Fixed-width 16-bit adds, one subtraction per face, masks by 16-bit wrap,
// and a multiply by 4 over the four tetrahedral faces.
// software simulation + place-and-route estimate only; power needs real board; not a physical chip claim.
module face_sum_recovery_v03 (
  input wire clk,
  input wire [15:0] s0,
  input wire [15:0] s1,
  input wire [15:0] s2,
  input wire [15:0] s3,
  output reg [15:0] total,
  output reg [15:0] face0,
  output reg [15:0] face1,
  output reg [15:0] face2,
  output reg [15:0] face3,
  output reg header_ok
);
  localparam [15:0] HEADER = 16'd1;
  reg [15:0] s0_q, s1_q, s2_q, s3_q;
  wire [15:0] pair01 = s0_q + s1_q;
  wire [15:0] pair23 = s2_q + s3_q;
  wire [15:0] vertex_sum = pair01 + pair23;
  wire header_match = (HEADER == 16'd1);
  wire [15:0] diff0 = vertex_sum - s3_q;
  wire [15:0] diff1 = vertex_sum - s2_q;
  wire [15:0] diff2 = vertex_sum - s1_q;
  wire [15:0] diff3 = vertex_sum - s0_q;
  wire [15:0] face0_c = diff0 * 16'd4;
  wire [15:0] face1_c = diff1 * 16'd4;
  wire [15:0] face2_c = diff2 * 16'd4;
  wire [15:0] face3_c = diff3 * 16'd4;

  always @(posedge clk) begin
    s0_q <= s0;
    s1_q <= s1;
    s2_q <= s2;
    s3_q <= s3;
    total <= vertex_sum;
    face0 <= face0_c;
    face1 <= face1_c;
    face2 <= face2_c;
    face3 <= face3_c;
    header_ok <= header_match;
  end
endmodule
